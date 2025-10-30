module kahoot_seal::allowlist;

use std::string::String;
use sui::dynamic_field as df;
use kahoot_seal::utils::is_prefix;

// Hata kodları
const EInvalidCap: u64 = 0;
const ENoAccess: u64 = 1;
const EDuplicate: u64 = 2;
const MARKER: u64 = 3;

//////////////////////////////////////////
/////// Yapılar
//////////////////////////////////////////

/// Yetkili adreslerin listesini tutan ana Allowlist yapısı
public struct Allowlist has key {
    id: UID,
    name: String,
    list: vector<address>,
}

/// Yönetici yeteneği (Cap) - allowlist'i yönetmek için gereklidir
public struct Cap has key {
    id: UID,
    allowlist_id: ID,
}

//////////////////////////////////////////
/////// Allowlist Oluşturma
//////////////////////////////////////////

/// Yönetici cap'i ile allowlist oluştur.
/// Kullanıcı ekleme/çıkarma ve blob yayımlamak için gerekli Cap'i döner.
public fun create_allowlist(name: String, ctx: &mut TxContext): Cap {
    let allowlist = Allowlist {
        id: object::new(ctx),
        list: vector::empty(),
        name: name,
    };
    let cap = Cap {
        id: object::new(ctx),
        allowlist_id: object::id(&allowlist),
    };
    transfer::share_object(allowlist);
    cap
}

/// Allowlist oluşturup Cap'i gönderen adrese transfer eden entry fonksiyon
/// CLI/PTB (Programmable Transaction Block) üzerinden kullanımı daha kolaydır
entry fun create_allowlist_entry(name: String, ctx: &mut TxContext) {
    transfer::transfer(create_allowlist(name, ctx), ctx.sender());
}

//////////////////////////////////////////
/////// Kullanıcı Yönetimi
//////////////////////////////////////////

/// Allowlist'e bir adres ekle (Cap gerektirir)
public fun add(allowlist: &mut Allowlist, cap: &Cap, account: address) {
    assert!(cap.allowlist_id == object::id(allowlist), EInvalidCap);
    assert!(!allowlist.list.contains(&account), EDuplicate);
    allowlist.list.push_back(account);
}

/// Kullanıcı eklemek için entry fonksiyon (CLI/PTB kolaylığı için)
entry fun add_entry(allowlist: &mut Allowlist, cap: &Cap, account: address) {
    add(allowlist, cap, account);
}

/// Allowlist'ten bir adresi kaldır (Cap gerektirir)
public fun remove(allowlist: &mut Allowlist, cap: &Cap, account: address) {
    assert!(cap.allowlist_id == object::id(allowlist), EInvalidCap);
    allowlist.list = allowlist.list.filter!(|x| x != account);
}

/// Kullanıcı kaldırmak için entry fonksiyon (CLI/PTB kolaylığı için)
entry fun remove_entry(allowlist: &mut Allowlist, cap: &Cap, account: address) {
    remove(allowlist, cap, account);
}

//////////////////////////////////////////
/////// Seal için Erişim Kontrolü
//////////////////////////////////////////

/// Bu allowlist için namespace (ID baytları) değeri
/// Şifreleme ID'leri için önek olarak kullanılır
public fun namespace(allowlist: &Allowlist): vector<u8> {
    allowlist.id.to_bytes()
}

/// Arayanın şifreleme ID'sine erişim hakkı olup olmadığını kontrol eden iç fonksiyon
fun approve_internal(caller: address, id: vector<u8>, allowlist: &Allowlist): bool {
    // 1. ID'nin doğru öneke (allowlist namespace) sahip olduğunu kontrol et
    let namespace = namespace(allowlist);
    if (!is_prefix(namespace, id)) {
        return false
    };

    // 2. Kullanıcının allowlist içinde olup olmadığını kontrol et
    allowlist.list.contains(&caller)
}

/// Seal için erişimi doğrulayan entry fonksiyon
/// Bir kullanıcı şifreli içeriği çözmeye çalıştığında çağrılır
entry fun seal_approve(id: vector<u8>, allowlist: &Allowlist, ctx: &TxContext) {
    assert!(approve_internal(ctx.sender(), id, allowlist), ENoAccess);
}

//////////////////////////////////////////
/////// Blob Yönetimi
//////////////////////////////////////////

/// Blob ID'sini allowlist'e yayımla (şifreli dosyayı ilişkilendir)
/// Yalnızca yöneticinin yayımlayabilmesi için Cap gereklidir
public fun publish(allowlist: &mut Allowlist, cap: &Cap, blob_id: String) {
    assert!(cap.allowlist_id == object::id(allowlist), EInvalidCap);
    df::add(&mut allowlist.id, blob_id, MARKER);
}

/// Blob yayımlamak için entry fonksiyon (CLI/PTB kolaylığı için)
entry fun publish_entry(allowlist: &mut Allowlist, cap: &Cap, blob_id: String) {
    publish(allowlist, cap, blob_id);
}

//////////////////////////////////////////
/////// Test Fonksiyonları
//////////////////////////////////////////

#[test_only]
public fun new_allowlist_for_testing(ctx: &mut TxContext): Allowlist {
    Allowlist {
        id: object::new(ctx),
        name: b"test".to_string(),
        list: vector::empty(),
    }
}

#[test_only]
public fun new_cap_for_testing(ctx: &mut TxContext, allowlist: &Allowlist): Cap {
    Cap {
        id: object::new(ctx),
        allowlist_id: object::id(allowlist),
    }
}

#[test_only]
public fun destroy_for_testing(allowlist: Allowlist, cap: Cap) {
    let Allowlist { id, .. } = allowlist;
    object::delete(id);
    let Cap { id, .. } = cap;
    object::delete(id);
}