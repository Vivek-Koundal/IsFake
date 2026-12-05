import ipaddress
import socket
from urllib.parse import urljoin, urlsplit, urlunsplit

import httpx
from bs4 import BeautifulSoup
from langdetect import DetectorFactory, LangDetectException, detect

DetectorFactory.seed = 0

MAX_FETCH_BYTES = 2_500_000
MAX_ARTICLE_CHARS = 20_000
MAX_REDIRECTS = 4
ALLOWED_CONTENT_TYPES = ("text/html", "application/xhtml+xml", "text/plain")


class InputNormalizationError(ValueError):
    pass


def detect_language(text: str) -> str:
    if len(text.strip()) < 20:
        return "und"
    try:
        return detect(text[:5000])
    except LangDetectException:
        return "und"


def _validate_public_url(value: str) -> str:
    try:
        parsed = urlsplit(value.strip())
        port = parsed.port
    except ValueError as error:
        raise InputNormalizationError("The article URL is malformed.") from error

    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        raise InputNormalizationError("Use a complete public http:// or https:// article URL.")
    if parsed.username or parsed.password:
        raise InputNormalizationError("URLs containing usernames or passwords are not accepted.")
    if port not in (None, 80, 443):
        raise InputNormalizationError("Only standard HTTP and HTTPS ports are supported.")

    host = parsed.hostname.rstrip(".").casefold()
    if host in {"localhost", "localhost.localdomain"} or host.endswith(".localhost") or host.endswith(".local"):
        raise InputNormalizationError("Local and private network URLs cannot be fetched.")

    try:
        addresses = {ipaddress.ip_address(host)}
    except ValueError:
        try:
            resolved = socket.getaddrinfo(host, port or (443 if parsed.scheme == "https" else 80), type=socket.SOCK_STREAM)
            addresses = {ipaddress.ip_address(item[4][0]) for item in resolved}
        except (OSError, ValueError) as error:
            raise InputNormalizationError("The article host could not be resolved.") from error

    if not addresses or any(not address.is_global for address in addresses):
        raise InputNormalizationError("The article host must resolve to a public internet address.")

    return urlunsplit((parsed.scheme, parsed.netloc, parsed.path or "/", parsed.query, ""))


def fetch_article_text(url: str) -> tuple[str, str]:
    current_url = _validate_public_url(url)
    headers = {
        "User-Agent": "IsFakeNewsReader/1.0 (+public article text extraction)",
        "Accept": "text/html,application/xhtml+xml,text/plain;q=0.8",
    }

    try:
        with httpx.Client(timeout=httpx.Timeout(12.0, connect=5.0), follow_redirects=False, headers=headers) as client:
            for redirect_count in range(MAX_REDIRECTS + 1):
                current_url = _validate_public_url(current_url)
                with client.stream("GET", current_url) as response:
                    if response.is_redirect:
                        location = response.headers.get("location")
                        if not location or redirect_count == MAX_REDIRECTS:
                            raise InputNormalizationError("The article URL redirected too many times.")
                        current_url = urljoin(current_url, location)
                        continue

                    response.raise_for_status()
                    content_type = response.headers.get("content-type", "").split(";", 1)[0].strip().lower()
                    if content_type not in ALLOWED_CONTENT_TYPES:
                        raise InputNormalizationError("That URL does not serve a supported HTML or text article.")
                    declared_size = response.headers.get("content-length")
                    if declared_size and int(declared_size) > MAX_FETCH_BYTES:
                        raise InputNormalizationError("The article page is too large to fetch.")

                    chunks = []
                    received = 0
                    for chunk in response.iter_bytes():
                        received += len(chunk)
                        if received > MAX_FETCH_BYTES:
                            raise InputNormalizationError("The article page is too large to fetch.")
                        chunks.append(chunk)
                    encoding = response.encoding or "utf-8"
                    page = b"".join(chunks).decode(encoding, errors="replace")
                    break
            else:
                raise InputNormalizationError("The article URL could not be fetched.")
    except InputNormalizationError:
        raise
    except (httpx.HTTPError, UnicodeError, ValueError) as error:
        raise InputNormalizationError("The article page could not be fetched. Check the URL and try again.") from error

    if content_type == "text/plain":
        article = BeautifulSoup(page, "html.parser").get_text(" ", strip=True)
    else:
        soup = BeautifulSoup(page, "html.parser")
        for element in soup(["script", "style", "noscript", "svg", "nav", "footer", "header", "aside"]):
            element.decompose()
        main = soup.find("article") or soup.find("main") or soup.body or soup
        article = main.get_text(" ", strip=True)

    normalized = " ".join(article.split())[:MAX_ARTICLE_CHARS]
    if len(normalized) < 40:
        raise InputNormalizationError("Not enough readable article text was found at that URL.")
    return normalized, current_url


def normalize_text(text: str) -> str:
    normalized = " ".join(text.replace("\x00", " ").split())
    if not normalized:
        raise InputNormalizationError("Add text before starting an analysis.")
    if len(normalized) > MAX_ARTICLE_CHARS:
        raise InputNormalizationError(f"Text is too long. Limit submissions to {MAX_ARTICLE_CHARS:,} characters.")
    return normalized
