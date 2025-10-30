module kahoot_seal::utils;

/// `prefix`, `word`'un önekiyse true döner.
/// Bir şifreleme ID'sinin bir allowlist'e ait olup olmadığını kontrol etmek için kullanılır.
public(package) fun is_prefix(prefix: vector<u8>, word: vector<u8>): bool {
    if (prefix.length() > word.length()) {
        return false
    };
    let mut i = 0;
    while (i < prefix.length()) {
        if (prefix[i] != word[i]) {
            return false
        };
        i = i + 1;
    };
    true
}

#[test]
fun test_is_prefix() {
    let prefix = b"hello";
    let word1 = b"hello world";
    let word2 = b"world";
    
    assert!(is_prefix(prefix, word1) == true, 1);
    assert!(is_prefix(prefix, word2) == false, 2);
}