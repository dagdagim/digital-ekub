import 'package:digital_ekub/core/net/read_cache.dart';
import 'package:digital_ekub/core/net/sealed_cache.dart';
import 'package:digital_ekub/core/storage/secret_store.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  const url = 'https://api.test/api/v1/users/me';
  const body = '{"t":1,"d":{"givenName":"Hana","dateOfBirth":"1995-04-12"}}';

  test('what reaches storage is ciphertext, and it reads back as written', () async {
    final disk = MemoryCacheStore();
    final cache = SealedCacheStore(disk, MemorySecretStore());
    await cache.put(url, body);
    expect(disk.values[url], isNot(contains('Hana')));
    expect(await cache.get(url), body);
  });

  test('an entry moved to another address, tampered with or left from before does not open', () async {
    final disk = MemoryCacheStore();
    final cache = SealedCacheStore(disk, MemorySecretStore());
    await cache.put(url, body);
    disk.values['https://api.test/api/v1/other'] = disk.values[url]!;
    expect(await cache.get('https://api.test/api/v1/other'), isNull);
    final sealed = disk.values[url]!;
    disk.values[url] = '${sealed.substring(0, sealed.length - 4)}AAAA';
    expect(await cache.get(url), isNull);
    disk.values[url] = body;
    expect(await cache.get(url), isNull);
  });

  test('sign-out destroys the key: copies of old files cannot be opened', () async {
    final disk = MemoryCacheStore();
    final secrets = MemorySecretStore();
    final cache = SealedCacheStore(disk, secrets);
    await cache.put(url, body);
    final copied = disk.values[url]!;
    await cache.clear();
    expect(await secrets.read(SealedCacheStore.keyName), isNull);
    disk.values[url] = copied;
    expect(await cache.get(url), isNull);
  });

  test('plain entries written before encryption are wiped on first use', () async {
    final disk = MemoryCacheStore()..values[url] = body;
    final cache = SealedCacheStore(disk, MemorySecretStore());
    await cache.put('https://api.test/api/v1/ekubs', '{}');
    expect(disk.values.containsKey(url), isFalse);
  });
}
