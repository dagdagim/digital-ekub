import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:video_player/video_player.dart';

import '../../app/providers.dart';
import '../../l10n/app_localizations.dart';
import '../../shared/theme/theme.dart';
import '../../shared/widgets.dart';

/// Ink on the pot's yellow, as everywhere the app puts text on gold.
const _sunInk = Color(0xFF16181D);

/// One short video. The files are served by the website at `/videos/<id>.mp4`.
class HowToVideo {
  const HowToVideo(this.id, this.title, this.seconds, this.icon);

  final String id;
  final String Function(AppLocalizations l) title;
  final int seconds;
  final IconData icon;

  String length() => '${seconds ~/ 60}:${(seconds % 60).toString().padLeft(2, '0')}';
}

/// The promos first (the explainer, then the two TikTok films), then the how-tos in the order
/// someone new needs them.
final howToVideos = <HowToVideo>[
  HowToVideo('promo', (l) => l.videoPromo, 42, Icons.play_arrow_rounded),
  HowToVideo('huss-v2', (l) => l.videoHussV2, 60, Icons.movie_outlined),
  HowToVideo('huss', (l) => l.videoHuss, 53, Icons.savings_outlined),
  HowToVideo('how-to-create-account', (l) => l.videoCreateAccount, 34, Icons.phone_iphone),
  HowToVideo('how-to-complete-profile', (l) => l.videoCompleteProfile, 33, Icons.person_outline),
  HowToVideo('how-to-pass-kyc', (l) => l.videoPassKyc, 38, Icons.badge_outlined),
  HowToVideo('how-to-fill-in-the-form', (l) => l.videoFillForm, 34, Icons.edit_note),
  HowToVideo('how-to-create-ekub', (l) => l.videoCreateEkub, 46, Icons.add_circle_outline),
  HowToVideo('how-to-join-ekub', (l) => l.videoJoinEkub, 35, Icons.group_add_outlined),
  HowToVideo('how-to-make-payment', (l) => l.videoMakePayment, 32, Icons.payments_outlined),
  HowToVideo('how-to-live-draw', (l) => l.videoLiveDraw, 34, Icons.casino_outlined),
  HowToVideo('how-to-withdraw', (l) => l.videoWithdraw, 32, Icons.account_balance_wallet_outlined),
  HowToVideo('how-to-connect-telegram', (l) => l.videoConnectTelegram, 27, Icons.send_outlined),
];

HowToVideo? howToVideo(String id) {
  for (final v in howToVideos) {
    if (v.id == id) return v;
  }
  return null;
}

/// Discover's strip of how-to videos: swipe sideways, tap one to watch it.
class HowToVideosStrip extends StatelessWidget {
  const HowToVideosStrip({super.key});

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final t = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(Space.s4, Space.s6, Space.s2, Space.s2),
          child: Row(
            children: [
              Expanded(
                child: Semantics(header: true, child: Text(l.howToVideos, style: t.titleMedium)),
              ),
              TextButton(
                key: const Key('howto.all'),
                onPressed: () => context.push('/videos'),
                child: Text(l.howToSeeAll),
              ),
            ],
          ),
        ),
        SizedBox(
          height: 196,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: Space.s4),
            itemCount: howToVideos.length,
            separatorBuilder: (_, _) => const SizedBox(width: Space.s3),
            itemBuilder: (context, i) => _VideoCard(howToVideos[i]),
          ),
        ),
      ],
    );
  }
}

/// A video as a small gold poster: what it teaches in the app's wide type, and how long it is.
class _VideoCard extends StatelessWidget {
  const _VideoCard(this.video);

  final HowToVideo video;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final c = context.colors;
    return Semantics(
      button: true,
      label: '${video.title(l)}, ${video.length()}',
      child: Material(
        color: c.gold,
        borderRadius: BorderRadius.circular(Radii.lg),
        child: InkWell(
          key: Key('howto.${video.id}'),
          borderRadius: BorderRadius.circular(Radii.lg),
          onTap: () => context.push('/videos/${video.id}'),
          child: SizedBox(
            width: 132,
            child: Padding(
              padding: const EdgeInsets.all(Space.s3),
              child: ExcludeSemantics(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Icon(video.icon, color: _sunInk, size: 22),
                    const Spacer(),
                    Text(
                      video.title(l),
                      maxLines: 4,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontFamily: wideFont,
                        fontFamilyFallback: ethiopicFallback,
                        fontWeight: FontWeight.w800,
                        fontSize: 15,
                        height: 1.15,
                        color: _sunInk,
                      ),
                    ),
                    const SizedBox(height: Space.s2),
                    Row(
                      children: [
                        const Icon(Icons.play_circle_fill, color: _sunInk, size: 18),
                        const SizedBox(width: 4),
                        Text(
                          video.length(),
                          style: const TextStyle(color: _sunInk, fontWeight: FontWeight.w600, fontSize: 13),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Every how-to video, as a list.
class HowToVideosScreen extends StatelessWidget {
  const HowToVideosScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    return Scaffold(
      appBar: AppBar(title: Text(l.howToVideos)),
      body: ListView(
        padding: const EdgeInsets.only(bottom: Space.s8),
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(Space.s4, Space.s4, Space.s4, 0),
            child: Text(l.howToIntro, style: Theme.of(context).textTheme.bodyMedium),
          ),
          Section(
            title: l.howToVideos,
            child: Panel(
              children: [
                for (final v in howToVideos)
                  ListRow(
                    key: Key('howto.row.${v.id}'),
                    leading: LeadIcon(v.icon),
                    title: Text(v.title(l)),
                    subtitle: Text(v.length()),
                    trailing: const Icon(Icons.play_circle_outline),
                    onTap: () => context.push('/videos/${v.id}'),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Plays one video from the website. Tap to pause or play; it never starts with the sound loud.
class HowToPlayerScreen extends ConsumerStatefulWidget {
  const HowToPlayerScreen({super.key, required this.id});

  final String id;

  @override
  ConsumerState<HowToPlayerScreen> createState() => _HowToPlayerScreenState();
}

class _HowToPlayerScreenState extends ConsumerState<HowToPlayerScreen> {
  VideoPlayerController? _video;
  var _failed = false;

  @override
  void initState() {
    super.initState();
    _open();
  }

  Future<void> _open() async {
    final base = ref.read(envProvider).webUrl.replaceAll(RegExp(r'/+$'), '');
    final controller = VideoPlayerController.networkUrl(Uri.parse('$base/videos/${widget.id}.mp4'));
    setState(() {
      _video = controller;
      _failed = false;
    });
    try {
      await controller.initialize();
      await controller.setVolume(0.8);
      await controller.play();
      if (mounted) setState(() {});
    } catch (_) {
      if (mounted) setState(() => _failed = true);
    }
  }

  @override
  void dispose() {
    _video?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    final video = howToVideo(widget.id);
    final controller = _video;
    final ready = controller != null && controller.value.isInitialized;
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(
        backgroundColor: Colors.black,
        foregroundColor: Colors.white,
        title: Text(video?.title(l) ?? l.howToVideos),
      ),
      body: Center(
        child: _failed || video == null
            ? Padding(
                padding: const EdgeInsets.all(Space.s6),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      l.howToPlayFailed,
                      textAlign: TextAlign.center,
                      style: const TextStyle(color: Colors.white),
                    ),
                    const SizedBox(height: Space.s4),
                    FilledButton(onPressed: _open, child: Text(l.retry)),
                  ],
                ),
              )
            : !ready
            ? const CircularProgressIndicator(color: Colors.white)
            : GestureDetector(
                key: const Key('howto.player'),
                onTap: () => setState(() {
                  controller.value.isPlaying ? controller.pause() : controller.play();
                }),
                child: AspectRatio(
                  aspectRatio: controller.value.aspectRatio,
                  child: Stack(
                    alignment: Alignment.bottomCenter,
                    children: [
                      VideoPlayer(controller),
                      ValueListenableBuilder<VideoPlayerValue>(
                        valueListenable: controller,
                        builder: (context, v, _) => v.isPlaying
                            ? const SizedBox.shrink()
                            : const Center(child: Icon(Icons.play_circle_fill, color: Colors.white, size: 72)),
                      ),
                      VideoProgressIndicator(
                        controller,
                        allowScrubbing: true,
                        colors: const VideoProgressColors(
                          playedColor: Color(0xFFFFC72C),
                          bufferedColor: Colors.white38,
                          backgroundColor: Colors.white12,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
      ),
    );
  }
}
