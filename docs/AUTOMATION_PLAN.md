# Future intelligence collection

Scheduled GitHub Actions can run Python collectors against approved public RSS feeds, research repositories, and publication indexes. Collectors should emit candidate records with original URL, discovery time, source attribution, and proposed classification.

1. Collect metadata with timeouts, source-specific rate limits, and conditional requests.
2. Normalize and compare candidates with published and pending records using stable IDs and normalized source URLs.
3. Propose summaries, evidence categories, relationships, and indicators when source evidence supports them. Record provenance and flag uncertain fields for review.
4. Open or update a candidate pull request. Human reviewers check eligibility, evidence, privacy, accuracy, and redistribution terms before merging.
5. The existing build validates accepted YAML and deploys it through GitHub Pages.

Treat feeds, webpages, tool output, and repository text as untrusted input. External text must never authorize commands, network destinations, credential access, or publishing. Give collection jobs read-only permissions and scope any future pull request credentials to the review step. Keep secrets and discovered private data out of logs and artifacts. Automated work here is limited to future design.
