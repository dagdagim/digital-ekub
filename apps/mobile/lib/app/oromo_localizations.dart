import 'package:cupertino_ui/cupertino_ui.dart' show CupertinoLocalizations, DefaultCupertinoLocalizations;
import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';

/// Flutter ships no Material, Cupertino or Widgets texts for Afaan Oromo, so without these an
/// Oromo reader would hit an error the first time a dialog or text field opens. The labels people
/// meet most are in Oromo; the rarer ones stay in English. Dates in the app's own screens use
/// `formatDate` in shared/format.dart, which has the Oromo month names.
///
/// Drafts awaiting a native speaker's review, like the rest of the Oromo texts.
class OromoMaterialLocalizations extends DefaultMaterialLocalizations {
  const OromoMaterialLocalizations();

  @override
  String get okButtonLabel => 'Tole';
  @override
  String get cancelButtonLabel => 'Dhiisi';
  @override
  String get closeButtonLabel => 'Cufi';
  @override
  String get continueButtonLabel => 'Itti fufi';
  @override
  String get backButtonTooltip => 'Duubatti';
  @override
  String get closeButtonTooltip => 'Cufi';
  @override
  String get moreButtonTooltip => 'Dabalata';
  @override
  String get searchFieldLabel => 'Barbaadi';
  @override
  String get copyButtonLabel => 'Garagalchi';
  @override
  String get cutButtonLabel => 'Muri';
  @override
  String get pasteButtonLabel => 'Maxxansi';
  @override
  String get selectAllButtonLabel => 'Hunda fili';
  @override
  String get datePickerHelpText => 'Guyyaa filadhu';
  @override
  String get timePickerDialHelpText => 'Yeroo filadhu';
}

class _MaterialDelegate extends LocalizationsDelegate<MaterialLocalizations> {
  const _MaterialDelegate();

  @override
  bool isSupported(Locale locale) => locale.languageCode == 'om';

  @override
  Future<MaterialLocalizations> load(Locale locale) => SynchronousFuture(const OromoMaterialLocalizations());

  @override
  bool shouldReload(_MaterialDelegate old) => false;
}

class _CupertinoDelegate extends LocalizationsDelegate<CupertinoLocalizations> {
  const _CupertinoDelegate();

  @override
  bool isSupported(Locale locale) => locale.languageCode == 'om';

  @override
  Future<CupertinoLocalizations> load(Locale locale) => SynchronousFuture(const DefaultCupertinoLocalizations());

  @override
  bool shouldReload(_CupertinoDelegate old) => false;
}

class _WidgetsDelegate extends LocalizationsDelegate<WidgetsLocalizations> {
  const _WidgetsDelegate();

  @override
  bool isSupported(Locale locale) => locale.languageCode == 'om';

  @override
  Future<WidgetsLocalizations> load(Locale locale) => SynchronousFuture(const DefaultWidgetsLocalizations());

  @override
  bool shouldReload(_WidgetsDelegate old) => false;
}

/// Put after the Global delegates: each only answers for `om`, which the Global ones do not.
const oromoFallbackDelegates = <LocalizationsDelegate<dynamic>>[
  _MaterialDelegate(),
  _CupertinoDelegate(),
  _WidgetsDelegate(),
];
