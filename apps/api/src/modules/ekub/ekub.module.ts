import { InjectQueue, Processor } from '@nestjs/bullmq';
import { DynamicModule, Logger, Module, OnModuleInit } from '@nestjs/common';
import { Job, Queue } from 'bullmq';
import { GracefulWorkerHost } from '../../common/queue/graceful-worker-host';
import { Queues } from '../../common/queue/queues';
import { NotificationsModule } from '../notifications/notifications.module';
import {
  AdminGroupsController,
  AdminRoundsController,
  ApplicationsController,
  DiscoveryController,
  EkubMembersController,
  EkubsController,
  InvitationsController,
  MyApplicationsController,
  RoundsController,
  RuleChangesController,
} from './api/ekub.controllers';
import { AdminCompanyEkubsController } from './api/company-ekubs.controllers';
import { ReferralsController } from './api/referrals.controllers';
import { ChatController } from './api/chat.controllers';
import { GoalsController } from './api/goals.controllers';
import {
  AdminOrganizerAgreementsController,
  OrganizerAgreementController,
} from './api/organizer-agreement.controllers';
import { AdminSignaturesController, SignaturesController } from './api/signatures.controllers';
import { AdminSwapsController, SwapsController } from './api/swaps.controllers';
import { SignaturesService } from './application/signatures.service';
import { InternalSignatureProvider, SIGNATURE_PROVIDER } from './infrastructure/signature-provider';
import { ActivationService } from './application/activation.service';
import { AdminGroupsService } from './application/admin-groups.service';
import { ChatService } from './application/chat.service';
import { GoalsService } from './application/goals.service';
import { OrganizerAgreementService } from './application/organizer-agreement.service';
import { DrawService } from './application/draw.service';
import { SwapsService } from './application/swaps.service';
import { ApplicationsService } from './application/applications.service';
import { DiscoveryService } from './application/discovery.service';
import { GroupAccess } from './application/group-access';
import { GroupViews } from './application/group-view';
import { GroupsService } from './application/groups.service';
import { InvitationsService } from './application/invitations.service';
import { EkubMaintenanceService } from './application/maintenance.service';
import { MembershipEngine } from './application/membership-engine';
import { MembershipsService } from './application/memberships.service';
import { RoundsService } from './application/rounds.service';
import { RuleChangesService } from './application/rule-changes.service';
import { ReceivingAccounts } from './application/receiving-accounts';
import { PlatformFeesReader } from './application/platform-fees.reader';
import { ReferralsService } from './application/referrals.service';
import { RulesPolicy } from './application/rules-policy';

const SERVICES = [
  GroupAccess,
  GroupViews,
  ReceivingAccounts,
  PlatformFeesReader,
  ReferralsService,
  RulesPolicy,
  MembershipEngine,
  GroupsService,
  MembershipsService,
  InvitationsService,
  ApplicationsService,
  DiscoveryService,
  ActivationService,
  RuleChangesService,
  RoundsService,
  DrawService,
  ChatService,
  GoalsService,
  OrganizerAgreementService,
  SwapsService,
  AdminGroupsService,
  EkubMaintenanceService,
];

const CUSTOMER_CONTROLLERS = [
  EkubsController,
  EkubMembersController,
  InvitationsController,
  DiscoveryController,
  ApplicationsController,
  MyApplicationsController,
  RuleChangesController,
  RoundsController,
  SwapsController,
  SignaturesController,
  ReferralsController,
  ChatController,
  GoalsController,
  OrganizerAgreementController,
];

/** Signing needs the SMS code service, which only the API loads. */
const API_ONLY = [SignaturesService, { provide: SIGNATURE_PROVIDER, useClass: InternalSignatureProvider }];

/** Groups, rules, memberships, invitations, discovery, applications, activation, rounds. */
@Module({})
export class EkubModule {
  static register(opts: { admin: boolean; http?: boolean }): DynamicModule {
    const http = opts.http ?? true;
    return {
      module: EkubModule,
      // Global: the worker processors and other modules (payouts, disputes) use these services.
      global: true,
      imports: [NotificationsModule],
      controllers: http
        ? [
            ...CUSTOMER_CONTROLLERS,
            ...(opts.admin
              ? [
                  AdminGroupsController,
                  AdminRoundsController,
                  AdminSwapsController,
                  AdminCompanyEkubsController,
                  AdminOrganizerAgreementsController,
                  AdminSignaturesController,
                ]
              : []),
          ]
        : [],
      providers: http ? [...SERVICES, ...API_ONLY] : SERVICES,
      exports: SERVICES,
    };
  }
}

/** Round lifecycle ticks (docs/12): each step is idempotent and re-checks state under the group lock. */
@Processor(Queues.ROUNDS, { concurrency: 1 })
export class RoundsTickProcessor extends GracefulWorkerHost implements OnModuleInit {
  private readonly logger = new Logger('RoundsTick');

  constructor(
    private readonly rounds: RoundsService,
    private readonly ruleChanges: RuleChangesService,
    private readonly draws: DrawService,
    @InjectQueue(Queues.ROUNDS) private readonly queue: Queue,
  ) {
    super();
  }

  async onModuleInit(): Promise<void> {
    await this.queue.upsertJobScheduler('rounds-tick', { every: 60_000 }, { name: 'tick' });
  }

  async process(_job: Job): Promise<Record<string, number>> {
    const opened = await this.rounds.openDueRounds();
    const deadlines = await this.rounds.evaluateDeadlines();
    const proposalsExpired = await this.ruleChanges.expireDue();
    const groupsCancelled = await this.rounds.cancelStaleGroups();
    // Backstop: members watching hold a live draw on time themselves.
    const liveDrawsHeld = await this.draws.holdDueLiveDraws();
    const result = { opened, ...deadlines, proposalsExpired, groupsCancelled, liveDrawsHeld };
    if (Object.values(result).some((n) => n > 0)) this.logger.log(result, 'rounds tick');
    return result;
  }
}

/** Debounce window for discovery refreshes triggered by group/membership events. */
const DISCOVERY_DEBOUNCE_MS = 2_000;

/**
 * Housekeeping and the discovery read model. Group and membership outbox events arrive here;
 * each schedules one debounced refresh per window instead of refreshing per event.
 */
@Processor(Queues.MAINTENANCE, { concurrency: 1 })
export class MaintenanceProcessor extends GracefulWorkerHost implements OnModuleInit {
  constructor(
    private readonly maintenance: EkubMaintenanceService,
    private readonly discovery: DiscoveryService,
    @InjectQueue(Queues.MAINTENANCE) private readonly queue: Queue,
  ) {
    super();
  }

  async onModuleInit(): Promise<void> {
    await this.queue.upsertJobScheduler('maintenance-tick', { every: 60_000 }, { name: 'tick' });
  }

  async process(job: Job): Promise<unknown> {
    if (job.name === 'tick') {
      return {
        invitationsExpired: await this.maintenance.expireInvitations(),
        applicationsExpired: await this.maintenance.expireApplications(),
        payoutAccountsActivated: await this.maintenance.activatePayoutAccounts(),
        discoveryRefreshed: await this.discovery.refresh().then(() => true),
      };
    }
    if (job.name === 'discovery-refresh') {
      await this.discovery.refresh();
      return { refreshed: true };
    }
    if (job.name.startsWith('group.') || job.name.startsWith('membership.')) {
      const now = Date.now();
      const bucket = Math.floor(now / DISCOVERY_DEBOUNCE_MS);
      await this.queue.add(
        'discovery-refresh',
        {},
        {
          jobId: `discovery-refresh-${bucket}`,
          delay: (bucket + 1) * DISCOVERY_DEBOUNCE_MS - now,
          removeOnComplete: true,
        },
      );
      return { scheduled: true };
    }
    return { ignored: job.name };
  }
}

@Module({ providers: [RoundsTickProcessor, MaintenanceProcessor] })
export class EkubWorkerModule {}
