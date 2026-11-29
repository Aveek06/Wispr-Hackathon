import json
import re

from backend import check, config

CONTENT = config.ROOT / "content"


def load(name):
    return json.loads((CONTENT / f"{name}.json").read_text(encoding="utf-8"))


def test_both_languages_have_the_same_keys():
    assert load("en").keys() == load("hi").keys()


def test_every_hindi_line_is_marked_unreviewed_until_approved():
    assert all(entry.get("reviewed") is False for entry in load("hi").values())


def test_placeholders_match_between_languages():
    pattern = re.compile(r"\{(\w+)\}")
    en, hi = load("en"), load("hi")
    for key in en:
        assert set(pattern.findall(en[key]["text"])) == set(pattern.findall(hi[key]["text"])), key


def test_every_scam_type_has_an_action_line():
    en = load("en")
    for type_id in check.scam_type_ids() + ["other"]:
        assert f"action_{type_id}" in en, type_id


def test_result_lines_exist_for_every_code():
    en = load("en")
    for verdict in check.VERDICTS:
        assert f"result_{verdict}_headline" in en
    for evidence in check.EVIDENCE:
        assert f"reason_{evidence}" in en
