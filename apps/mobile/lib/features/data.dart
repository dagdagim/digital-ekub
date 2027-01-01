import 'dart:typed_data';

import 'package:api_client/api_client.dart';
import 'package:dio/dio.dart' show Options, ResponseType;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show ProviderOrFamily;

import '../app/lite_mode.dart';
import '../app/providers.dart';

/// Lite mode asks for smaller pages.
int _page(Ref ref, int normal) => LiteLimits.page(ref.watch(liteModeProvider), normal);

// Reads for the signed-in customer. Each is rebuilt when the session changes (sessionApi) and
// dropped when no screen shows it; push messages invalidate them (app.dart).

final meProvider = FutureProvider.autoDispose<MeResponse>((ref) => sessionApi(ref).users.me());

/// The terms an organiser accepts before running an Ekub through Digital Ekub's account, with the
/// commission staff set. Read again whenever they change.
final organizerAgreementProvider = FutureProvider.autoDispose<OrganizerAgreementResponse>(
  (ref) => sessionApi(ref).organizerAgreement.current(),
);

/// Contributions with a status: `DUE`, `OVERDUE`, … across all Ekubs.
final contributionsByStatusProvider = FutureProvider.autoDispose.family<ObligationPage, String?>(
  (ref, status) => sessionApi(ref).contributions.list(status: status, limit: _page(ref, 50)),
);

/// The screenshot or receipt a payer sent with a payment, for the payer and whoever confirms it.
/// Fetched with the customer's sign-in and never cached on the phone.
final evidenceProvider = FutureProvider.autoDispose.family<({Uint8List bytes, String type}), String>((ref, id) async {
  sessionApi(ref); // rebuilt when the customer changes
  final res = await ref
      .watch(apiStackProvider)
      .dio
      .get<List<int>>(
        '/api/v1/contribution-records/${Uri.encodeComponent(id)}/evidence',
        options: Options(responseType: ResponseType.bytes),
      );
  return (bytes: Uint8List.fromList(res.data ?? const []), type: res.headers.value('content-type') ?? '');
});

final pendingAttestationsProvider = FutureProvider.autoDispose<List<PendingAttestationResponse>>(
  (ref) => sessionApi(ref).contributionRecords.pending(),
);

final myEkubsProvider = FutureProvider.autoDispose<GroupPage>(
  (ref) => sessionApi(ref).ekubs.list(limit: _page(ref, 50)),
);

final ekubProvider = FutureProvider.autoDispose.family<GroupResponse, String>(
  (ref, id) => sessionApi(ref).ekubs.get(id: id),
);

final roundsProvider = FutureProvider.autoDispose.family<List<RoundResponse>, String>(
  (ref, id) => sessionApi(ref).ekubMembers.roundsList(id: id),
);

final membersProvider = FutureProvider.autoDispose.family<List<MemberResponse>, String>(
  (ref, id) => sessionApi(ref).ekubMembers.members(id: id),
);

final announcementsProvider = FutureProvider.autoDispose.family<AnnouncementPage, String>(
  (ref, id) => sessionApi(ref).ekubMembers.announcements(id: id, limit: _page(ref, 20)),
);

/// My contributions in one Ekub.
final myGroupContributionsProvider = FutureProvider.autoDispose.family<ObligationPage, String>(
  (ref, id) => sessionApi(ref).contributions.list(groupId: id, limit: _page(ref, 50)),
);

final groupPayoutsProvider = FutureProvider.autoDispose.family<List<PayoutRequestResponse>, String>(
  (ref, id) => sessionApi(ref).payouts.listForGroup(id: id),
);

/// One Ekub's money record: every member payment and every pot handed over.
final moneyRecordProvider = FutureProvider.autoDispose.family<MoneyRecordResponse, String>(
  (ref, id) => sessionApi(ref).moneyRecord.moneyRecord(id: id),
);

/// The organizer's payment table: a row per member, a box per round.
final paymentSheetProvider = FutureProvider.autoDispose.family<PaymentSheetResponse, String>(
  (ref, id) => sessionApi(ref).moneyRecord.paymentSheet(id: id),
);

final contributionProvider = FutureProvider.autoDispose.family<ObligationResponse, String>(
  (ref, id) => sessionApi(ref).contributions.get(id: id),
);

final receiptProvider = FutureProvider.autoDispose.family<ReceiptResponse, String>(
  (ref, id) => sessionApi(ref).contributions.receipt(id: id),
);

final payoutProvider = FutureProvider.autoDispose.family<PayoutRequestResponse, String>(
  (ref, id) => sessionApi(ref).payouts.get(id: id),
);

final inboxProvider = FutureProvider.autoDispose<InboxResponse>(
  (ref) => sessionApi(ref).notifications.inbox(limit: _page(ref, 50)),
);

final sessionsProvider = FutureProvider.autoDispose<List<SessionResponse>>(
  (ref) => sessionApi(ref).auth.sessionsList(),
);

final devicesProvider = FutureProvider.autoDispose<List<DeviceResponse>>((ref) => sessionApi(ref).auth.devicesList());

final payoutAccountsProvider = FutureProvider.autoDispose<List<PayoutAccountResponse>>(
  (ref) => sessionApi(ref).payoutAccounts.list(),
);

final organizerDashboardProvider = FutureProvider.autoDispose<Object?>((ref) => sessionApi(ref).organizer.dashboard());

final verificationProvider = FutureProvider.autoDispose<VerificationStatusResponse>(
  (ref) => sessionApi(ref).verification.status(),
);

/// Public Ekubs, filtered: a record so equal filters share one read.
typedef DiscoverFilter = ({String q, String? frequency, bool verifiedOnly, String sort});

final discoverProvider = FutureProvider.autoDispose.family<DiscoveryPage, DiscoverFilter>(
  (ref, f) => sessionApi(ref).discovery.search(
    limit: _page(ref, 30),
    q: f.q.trim().isEmpty ? null : f.q.trim(),
    frequency: f.frequency,
    verifiedOnly: f.verifiedOnly ? true : null,
    hasCapacity: true,
    sort: f.sort,
  ),
);

final discoveryDetailProvider = FutureProvider.autoDispose.family<DiscoveryDetail, String>(
  (ref, id) => sessionApi(ref).discovery.get(id: id),
);

final eligibilityProvider = FutureProvider.autoDispose.family<EligibilityResponse, String>(
  (ref, id) => sessionApi(ref).discovery.eligibility(id: id),
);

final myApplicationsProvider = FutureProvider.autoDispose<ApplicationPage>(
  (ref) => sessionApi(ref).myApplications.list(limit: _page(ref, 50)),
);

/// Join requests for one Ekub (organiser and group admins).
final groupApplicationsProvider = FutureProvider.autoDispose.family<GroupApplicationPage, String>(
  (ref, id) => sessionApi(ref).ekubMembers.applicationsList(id: id, limit: _page(ref, 50)),
);

final invitationsProvider = FutureProvider.autoDispose.family<List<InvitationResponse>, String>(
  (ref, id) => sessionApi(ref).ekubMembers.invitationsList(id: id),
);

final ruleChangesProvider = FutureProvider.autoDispose.family<List<RuleChangeResponse>, String>(
  (ref, id) => sessionApi(ref).ekubMembers.ruleChangesList(id: id),
);

final roundDetailProvider = FutureProvider.autoDispose.family<RoundDetailResponse, String>(
  (ref, id) => sessionApi(ref).rounds.get(id: id),
);

final payoutEligibilityProvider = FutureProvider.autoDispose.family<PayoutEligibilityResponse, String>(
  (ref, roundId) => sessionApi(ref).payouts.eligibility(id: roundId),
);

/// Not typed in the contract: what disputes.service.ts returns, read as maps.
final disputesProvider = FutureProvider.autoDispose<Object?>(
  (ref) => sessionApi(ref).disputes.list(limit: _page(ref, 50)),
);

final disputeProvider = FutureProvider.autoDispose.family<Object?, String>(
  (ref, id) => sessionApi(ref).disputes.get(id: id),
);

final mySubscriptionProvider = FutureProvider.autoDispose<MySubscriptionResponse>(
  (ref) => sessionApi(ref).subscriptions.me(),
);

final plansProvider = FutureProvider.autoDispose<List<PlanResponse>>((ref) => sessionApi(ref).subscriptions.plans());

final invoicesProvider = FutureProvider.autoDispose<List<InvoiceResponse>>(
  (ref) => sessionApi(ref).subscriptions.invoices(),
);

final preferencesProvider = FutureProvider.autoDispose<PreferencesResponse>(
  (ref) => sessionApi(ref).notifications.preferences(),
);

final organizerOutstandingProvider = FutureProvider.autoDispose.family<Object?, String>(
  (ref, id) => sessionApi(ref).organizer.outstanding(id: id),
);

final organizerActivityProvider = FutureProvider.autoDispose.family<Object?, String>(
  (ref, id) => sessionApi(ref).organizer.activity(id: id, limit: _page(ref, 50)),
);

/// The `data` list of an untyped page, as maps.
List<Map<String, dynamic>> rowsOf(Object? page) {
  final data = page is Map ? page['data'] : page;
  return data is List
      ? [
          for (final r in data)
            if (r is Map) Map<String, dynamic>.from(r),
        ]
      : const [];
}

/// Everything a push message may have changed.
/// [invalidate] is `ref.invalidate` of a WidgetRef or Ref.
void refreshAfterPush(void Function(ProviderOrFamily) invalidate, Map<String, Object?> data) {
  invalidate(inboxProvider);
  invalidate(pendingAttestationsProvider);
  invalidate(contributionsByStatusProvider);
  invalidate(myEkubsProvider);
  final group = data['groupId'];
  if (group is String) {
    invalidate(ekubProvider(group));
    invalidate(roundsProvider(group));
    invalidate(myGroupContributionsProvider(group));
    invalidate(groupPayoutsProvider(group));
    invalidate(moneyRecordProvider(group));
    invalidate(paymentSheetProvider(group));
  }
  final obligation = data['obligationId'];
  if (obligation is String) invalidate(contributionProvider(obligation));
  final payout = data['payoutId'];
  if (payout is String) invalidate(payoutProvider(payout));
}
