import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:qr/qr.dart';

import 'widgets.dart';

/// Opens Telegram's share sheet with a link and a line of text.
String telegramShare(String link, String text) =>
    'https://t.me/share/url?url=${Uri.encodeComponent(link)}&text=${Uri.encodeComponent(text)}';

/// Only Telegram's own share address is ever opened from a link the API sent.
bool isTelegramShare(String? url) => url != null && url.startsWith('https://t.me/share/url?');

/// A referral code as the API hands it out; anything else is left out of links.
final _refCode = RegExp(r'^[A-Za-z0-9_-]{1,60}$');

/// A public Ekub's web link, carrying the sharer's referral code.
String ekubShareLink(String webOrigin, String ekubId, [String? code]) {
  final base = Uri.parse(webOrigin);
  return base
      .replace(
        path: '/discover/$ekubId',
        queryParameters: code != null && _refCode.hasMatch(code) ? {'ref': code} : null,
      )
      .toString();
}

/// A QR code drawn on the phone (no image from the network), dark on white so any camera reads it.
class QrCodeView extends StatelessWidget {
  const QrCodeView({super.key, required this.data, this.size = 180, required this.semanticLabel});

  final String data;
  final double size;
  final String semanticLabel;

  @override
  Widget build(BuildContext context) {
    final image = QrImage(QrCode.fromData(data: data, errorCorrectLevel: QrErrorCorrectLevel.M));
    return Semantics(
      label: semanticLabel,
      image: true,
      child: Container(
        width: size,
        height: size,
        padding: const EdgeInsets.all(10),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(Radii.md)),
        child: CustomPaint(painter: _QrPainter(image)),
      ),
    );
  }
}

class _QrPainter extends CustomPainter {
  _QrPainter(this.image);

  final QrImage image;

  @override
  void paint(Canvas canvas, Size size) {
    final n = image.moduleCount;
    final cell = size.shortestSide / n;
    final ink = Paint()..color = const Color(0xFF16181D);
    final path = Path();
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        if (image.isDark(r, c)) path.addRect(Rect.fromLTWH(c * cell, r * cell, cell + 0.3, cell + 0.3));
      }
    }
    canvas.drawPath(path, ink);
  }

  @override
  bool shouldRepaint(_QrPainter old) => old.image != image;
}

/// A link to pass on: its QR code, Telegram, and copy.
class SharePanel extends StatelessWidget {
  const SharePanel({super.key, required this.link, required this.telegram, required this.qrLabel});

  final String link;
  final String telegram;
  final String qrLabel;

  @override
  Widget build(BuildContext context) {
    final l = context.l10n;
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        QrCodeView(key: const Key('share.qr'), data: link, semanticLabel: qrLabel),
        const SizedBox(height: Space.s3),
        Wrap(
          spacing: Space.s2,
          alignment: WrapAlignment.center,
          children: [
            FilledButton.icon(
              key: const Key('share.telegram'),
              onPressed: () => openLink(context, telegram),
              icon: const Icon(Icons.send_outlined, size: 18),
              label: Text(l.shareTelegram),
            ),
            OutlinedButton.icon(
              key: const Key('share.copy'),
              onPressed: () {
                Clipboard.setData(ClipboardData(text: link));
                ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l.copied)));
              },
              icon: const Icon(Icons.copy, size: 18),
              label: Text(l.copy),
            ),
          ],
        ),
      ],
    );
  }
}
