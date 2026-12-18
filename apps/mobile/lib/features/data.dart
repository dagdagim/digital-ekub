import 'package:api_client/api_client.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show ProviderOrFamily;

import '../app/providers.dart';

// Reads for the signed-in customer. Each is rebuilt when the session changes (sessionApi) and
// dropped when no screen shows it; push messages invalidate them (app.dart).

final meProvider = FutureProvider.autoDispose<MeResponse>((ref) => sessionApi(ref).users.me());

/// Contributions with a status: `DUE`, `OVERDUE`, … across all Ekubs.
final contributionsByStatusProvider = FutureProvider.autoDispose.family<ObligationPage, String?>(
  (ref, status) => sessionApi(ref).contributions.list(status: status, limit: 50),
);

final pendingAttestationsProvider = FutureProvider.autoDispose<List<PendingAttestationResponse>>(
  (ref) => sessionApi(ref).contributionRecords.pending(),
);

final myEkubsProvider = FutureProvider.autoDispose<GroupPage>((ref) => sessionApi(ref).ekubs.list(limit: 50));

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
  (ref, id) => sessionApi(ref).ekubMembers.announcements(id: id, limit: 20),
);

/// My contributions in one Ekub.
final myGroupContributionsProvider = FutureProvider.autoDispose.family<ObligationPage, String>(
  (ref, id) => sessionApi(ref).contributions.list(groupId: id, limit: 50),
);

final groupPayoutsProvider = FutureProvider.autoDispose.family<List<PayoutRequestResponse>, String>(
  (ref, id) => sessionApi(ref).payouts.listForGroup(id: id),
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
  (ref) => sessionApi(ref).notifications.inbox(limit: 50),
);

final sessionsProvider = FutureProvider.autoDispose<List<SessionResponse>>(
  (ref) => sessionApi(ref).auth.sessionsList(),
);

final devicesProvider = FutureProvider.autoDispose<List<DeviceResponse>>((ref) => sessionApi(ref).auth.devicesList());

final payoutAccountsProvider = FutureProvider.autoDispose<List<PayoutAccountResponse>>(
  (ref) => sessionApi(ref).payoutAccounts.list(),
);

final organizerDashboardProvider = FutureProvider.autoDispose<Object?>((ref) => sessionApi(ref).organizer.dashboard());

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
  }
  final obligation = data['obligationId'];
  if (obligation is String) invalidate(contributionProvider(obligation));
  final payout = data['payoutId'];
  if (payout is String) invalidate(payoutProvider(payout));
}
