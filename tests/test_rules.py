from backend import rules


def flags(text):
    return rules.analyze(text)["flags"]


def test_shortened_link_flagged():
    assert "shortened_link" in flags("Update KYC now: http://bit.ly/sbi-kyc-upd8")
    assert "shortened_link" in flags("आधार अपडेट करें: tinyurl.com/aadhar-update")


def test_ip_link_flagged():
    assert "ip_link" in flags("claim here http://192.168.4.7/claim")


def test_brand_mismatch_flagged_but_official_domain_is_not():
    assert "brand_mismatch" in flags("Login at hdfc-secure-login.in/verify")
    assert "brand_mismatch" not in flags("Login at https://www.hdfcbank.com/personal")
    assert "brand_mismatch" not in flags("see https://www.onlinesbi.sbi/")


def test_odd_ending_flagged():
    assert "odd_ending" in flags("pay at https://pay-bijli.xyz/now")
    assert "odd_ending" in flags("install http://example.com/update.apk")


def test_foreign_prefix_only_with_bank_context():
    assert "foreign_prefix" in flags("Your HDFC card is blocked. Call +92 300 1234567")
    assert "foreign_prefix" not in flags("Call me on +92 300 1234567")
    assert "foreign_prefix" not in flags("Your bank asks to call +91 98765 43210")


def test_keywords():
    assert "keyword_otp" in flags("please tell me the OTP")
    assert "keyword_otp" in flags("ओटीपी बता दीजिए")
    assert "keyword_pin" in flags("enter your UPI PIN")
    assert "keyword_remote_app" in flags("download AnyDesk")
    assert "keyword_remote_app" in flags("एनीडेस्क डाउनलोड करो")
    assert flags("my daughter will visit on Saturday") == []


def test_scam_words_are_flagged_in_english_hinglish_and_hindi():
    assert "keyword_scam_words" in flags("this is a scam call")
    assert "keyword_scam_words" in flags("I think someone is trying to cheat me")
    assert "keyword_scam_words" in flags("ye dhokha lag raha hai")
    assert "keyword_scam_words" in flags("यह ठगी है")
    assert "keyword_scam_words" in flags("this is a fake link")
    assert "keyword_scam_words" not in flags("my daughter will visit on Saturday")


def test_numbers_extracted_not_short_amounts():
    found = rules.analyze("Pay Rs 1,420 or call +91 98765 43210 now, 25,00,000 prize")
    assert found["numbers"] == ["+91 98765 43210"]


def test_mentions_link_or_number_for_spoken_forms():
    assert rules.analyze("go to sbi dot com")["mentions_link_or_number"]
    assert rules.analyze("call 9876543210")["mentions_link_or_number"]
    assert not rules.analyze("they asked for 30000 rupees")["mentions_link_or_number"]


def test_trailing_punctuation_is_not_part_of_link():
    assert rules.analyze("see tinyurl.com/abc.")["links"] == ["tinyurl.com/abc"]
