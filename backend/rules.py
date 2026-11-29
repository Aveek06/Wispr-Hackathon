"""Rule checks that run before the model. Links are parsed, never opened."""
import re
from urllib.parse import urlparse

SHORTENERS = {
    "bit.ly", "tinyurl.com", "t.co", "goo.gl", "cutt.ly", "rb.gy", "is.gd",
    "ow.ly", "shorturl.at", "tiny.cc", "rebrand.ly", "t.ly", "bit.do", "buff.ly",
}

ODD_TLDS = {
    "xyz", "top", "click", "live", "site", "online", "icu", "vip", "cc", "tk",
    "ml", "cf", "gq", "work", "loan", "support", "buzz", "rest", "cyou", "sbs",
    "cfd", "help", "link", "zip", "mov", "monster", "fit",
}

# brand keyword -> official registered domains
BRANDS = {
    "sbi": ["sbi.co.in", "onlinesbi.sbi", "onlinesbi.com", "sbi.bank.in"],
    "hdfc": ["hdfcbank.com", "hdfc.com", "hdfcbank.net"],
    "icici": ["icicibank.com", "icici.com"],
    "axisbank": ["axisbank.com"],
    "kotak": ["kotak.com"],
    "paytm": ["paytm.com", "paytmbank.com"],
    "phonepe": ["phonepe.com"],
    "amazon": ["amazon.in", "amazon.com"],
    "flipkart": ["flipkart.com"],
    "airtel": ["airtel.in", "airtel.com"],
    "irctc": ["irctc.co.in"],
    "incometax": ["incometax.gov.in"],
    "uidai": ["uidai.gov.in"],
    "fedex": ["fedex.com"],
    "bluedart": ["bluedart.com"],
    "lic": ["licindia.in"],
    "jio": ["jio.com"],
}

KEYWORDS = {
    "keyword_otp": re.compile(r"(?i)\botp\b|ओटीपी|ओ\.\s?टी\.\s?पी"),
    "keyword_pin": re.compile(r"(?i)\bpin\b|पिन"),
    "keyword_cvv": re.compile(r"(?i)\bcvv\b|सीवीवी"),
    "keyword_remote_app": re.compile(
        r"(?i)any\s?desk|team\s?viewer|quick\s?support|rust\s?desk|एनीडेस्क|टीमव्यूअर|टीम\s?व्यूअर"
    ),
}

# The speaker themselves says it looks like a scam: never let the model call that "safe".
KEYWORDS["keyword_scam_words"] = re.compile(
    r"(?i)\b(?:scams?|scammers?|fraud(?:ster)?s?|fake|cheat(?:ed|ing|er)?|suspicious|phishing|dhoka|dhokha|thag|thagi)\b"
    r"|धोखा|धोखाधड़ी|ठग|ठगी|फ्रॉड|फ़्रॉड|नकली|संदिग्ध"
)

BANKISH = re.compile(
    r"(?i)\b(bank|card|account|a/c|kyc|upi|atm|debit|credit)\b|बैंक|कार्ड|खाता|खाते|केवाईसी"
)

_URL = re.compile(
    r"""(?ix)
    (?:https?://|www\.)[^\s<>"']+
    |
    \b(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?:/[^\s<>"']*)?
    """
)
_PHONE = re.compile(r"(?<![\w.])(?:\+|00)?\d[\d\s\-().]{7,}\d(?!\w)")
_IPV4 = re.compile(r"^\d{1,3}(?:\.\d{1,3}){3}$")
_SPOKEN_DOT = re.compile(r"(?i)\bdot\s*(?:com|in|co|org|net|xyz|info|me|ly)\b|डॉट\s*(?:कॉम|इन|कॉ)")
_SECOND_LEVEL = {"co", "com", "org", "net", "gov", "ac", "nic", "edu"}


def registered_domain(host: str) -> str:
    labels = host.split(".")
    if len(labels) >= 3 and labels[-1] in {"in", "uk", "au"} and labels[-2] in _SECOND_LEVEL:
        return ".".join(labels[-3:])
    return ".".join(labels[-2:])


def _host(link: str) -> str:
    target = link if "://" in link else "http://" + link
    try:
        return (urlparse(target).hostname or "").lower()
    except ValueError:
        return ""


def extract_links(text: str) -> list[str]:
    links = []
    for match in _URL.finditer(text):
        link = match.group(0).rstrip(".,;:!?)\"'")
        if _host(link) and link not in links:
            links.append(link)
    return links


def extract_numbers(text: str) -> list[dict]:
    numbers = []
    for match in _PHONE.finditer(text):
        raw = match.group(0).strip()
        digits = re.sub(r"\D", "", raw)
        if not 10 <= len(digits) <= 15:
            continue
        international = raw.startswith("+") or raw.startswith("00")
        national = digits[2:] if raw.startswith("00") else digits
        foreign = international and not national.startswith("91")
        numbers.append({"raw": raw, "digits": digits, "foreign": foreign})
    return numbers


def _link_flags(link: str) -> list[str]:
    flags = []
    host = _host(link)
    if not host:
        return flags
    reg = registered_domain(host)
    path = link.split("/", 3)[3].lower() if link.count("/") >= 3 else ""
    if reg in SHORTENERS or host in SHORTENERS:
        flags.append("shortened_link")
    if _IPV4.match(host):
        flags.append("ip_link")
    tld = host.rsplit(".", 1)[-1]
    if tld in ODD_TLDS or path.split("?")[0].endswith(".apk"):
        flags.append("odd_ending")
    tokens = set(re.split(r"[.\-_]", host))
    for brand, official in BRANDS.items():
        present = brand in host if len(brand) >= 4 else brand in tokens
        if present and not any(reg == o or host.endswith("." + o) for o in official):
            flags.append("brand_mismatch")
            break
    return flags


def analyze(text: str) -> dict:
    links = extract_links(text)
    numbers = extract_numbers(text)
    flags: set[str] = set()
    for link in links:
        flags.update(_link_flags(link))
    if any(n["foreign"] for n in numbers) and BANKISH.search(text):
        flags.add("foreign_prefix")
    for name, pattern in KEYWORDS.items():
        if pattern.search(text):
            flags.add(name)
    return {
        "links": links,
        "numbers": [n["raw"] for n in numbers],
        "flags": sorted(flags),
        "mentions_link_or_number": bool(links or numbers or _SPOKEN_DOT.search(text)),
    }
