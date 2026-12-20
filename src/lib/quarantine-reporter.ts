import type { Reporter, TestCase, TestResult, FullResult } from "@playwright/test/reporter";
import { quarantineAllowlist, validateQuarantineAllowlist } from "../config/security";
import * as fs from "fs";
import * as path from "path";

export default class QuarantineReporter implements Reporter {
  private flakyTests: Array<{
    title: string;
    file: string;
    retryCount: number;
    failureSignatures: string[];
    artifacts: string[];
  }> = [];
  private errors: string[] = [];

  onTestEnd(test: TestCase, result: TestResult) {
    const isFlaky = result.retry > 0 && result.status === "passed";
    const isFailed = result.status === "failed";

    if (isFlaky || isFailed) {
      const file = test.location.file;
      const title = test.title;
      const failureSignatures = result.error?.message ? [result.error.message.split("\n")[0]] : [];
      const artifacts = [...
        result.attachments
          .filter((a) => a.path)
          .map((a) => a.path as string),
        ...result.steps
          .flatMap((s) => s.attachments)
          .filter((a) => a.path)
          .map((a) => a.path as string)
      ];

      if (isFlaky) {
        this.flakyTests.push({
          title,
          file,
          retryCount: result.retry,
          failureSignatures,
          artifacts
        });

        // Check allowlist
        const matchedAllowlist = quarantineAllowlist.find((entry) => file.includes(entry.specPattern) || entry.specPattern.includes(file));
        if (!matchedAllowlist) {
          this.errors.push(`Un-allowlisted flaky test detected: ${file} (${title})`);
        } else {
          const validation = validateQuarantineAllowlist(matchedAllowlist);
          if (!validation.valid) {
            this.errors.push(`Invalid quarantine entry for ${file}: ${validation.error}`);
          }
        }
      }

      if (isFailed && file.toLowerCase().includes("payment") && file.toLowerCase().includes("release")) {
        this.errors.push(`Release-critical payment failure prohibited: ${file} (${title})`);
      }
    }
  }

  onEnd(result: FullResult) {
    const report = {
      timestamp: new Date().toISOString(),
      status: result.status,
      flakyCount: this.flakyTests.length,
      flakyTests: this.flakyTests,
      quarantineErrors: this.errors
    };

    const reportDir = path.join(process.cwd(), "test-results");
    if (!fs.existsSync(reportDir)) {
      fs.mkdirSync(reportDir, { recursive: true });
    }
    fs.writeFileSync(path.join(reportDir, "quarantine-report.json"), JSON.stringify(report, null, 2));

    console.log(`[QuarantineReporter] Published quarantine report with ${this.flakyTests.length} flaky test(s).`);

    if (this.errors.length > 0) {
      console.error("[QuarantineReporter] Quarantine verification failed:");
      for (const err of this.errors) {
        console.error(`  - ${err}`);
      }
      result.status = "failed";
    }
  }
}
