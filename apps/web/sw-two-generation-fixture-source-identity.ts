import { createHash } from "node:crypto";
import { lstatSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const SW_TWO_GENERATION_FIXTURE_CRITICAL_SOURCE_ALGORITHM = "sha256" as const;
export const SW_TWO_GENERATION_FIXTURE_CRITICAL_SOURCE_DOMAIN =
  "hakimi-sw-two-generation-critical-source-set-v3" as const;

type ExpectedCriticalSource = Readonly<{
  role: string;
  path: string;
  size: number;
  rawSha256: string;
  normalizedSha256: string;
}>;

// This is a deliberately bounded critical set, not a claim that every
// transitive build dependency has been frozen. This module's own bytes are
// independently frozen by release governance to avoid a self-hash cycle.
// Formal artifact inventories and real-host evidence remain separate gates.
// Epoch v3 keeps the critical source scope and binds the new settings routes and archive error screen.
// The complete v2 identity is retained in scripts/fixtures/sw-critical-source-226d155.json.
export const SW_TWO_GENERATION_FIXTURE_EXPECTED_CRITICAL_SOURCES:
readonly ExpectedCriticalSource[] = Object.freeze([
  { role: "harness_helper", path: "apps/web/e2e/full-backup-helpers.ts", size: 18199, rawSha256: "5ffe84fa87706e2f37eaec98a809b9b7ae602ff9df169a3610e82fbb2d9442c7", normalizedSha256: "5ffe84fa87706e2f37eaec98a809b9b7ae602ff9df169a3610e82fbb2d9442c7" },
  { role: "harness_browser_context", path: "apps/web/e2e/release-browser-persistent-context.ts", size: 4101, rawSha256: "729def903b21aa961bb9d0e87fe07ae4073576645a4a698a4435c3ecb8666edc", normalizedSha256: "729def903b21aa961bb9d0e87fe07ae4073576645a4a698a4435c3ecb8666edc" },
  { role: "harness_spec", path: "apps/web/e2e/service-worker-two-generation.spec.ts", size: 35591, rawSha256: "1d87c6a1b9a6a22531c56584dd99736c80d1814934621a55abd2a81f84cc8b83", normalizedSha256: "1d87c6a1b9a6a22531c56584dd99736c80d1814934621a55abd2a81f84cc8b83" },
  { role: "harness_storage_reader", path: "apps/web/e2e/storage-v13-native-readonly.ts", size: 23244, rawSha256: "9852404a24f107ee73e0edf36ed658ec07f008e27dd02d9df981f352e777f861", normalizedSha256: "9852404a24f107ee73e0edf36ed658ec07f008e27dd02d9df981f352e777f861" },
  { role: "harness_browser_matrix", path: "apps/web/playwright.release-browser-matrix.ts", size: 2683, rawSha256: "dd17289df1c7007318d36a158e52abab49534828c2cc1d4598ae424526afa5a3", normalizedSha256: "dd17289df1c7007318d36a158e52abab49534828c2cc1d4598ae424526afa5a3" },
  { role: "harness_reporter", path: "apps/web/playwright.sw-two-generation-fixture-reporter.ts", size: 11769, rawSha256: "c6c587f2c81ebcf9883db8288998df2bfa060adfb35c18b5b56777e2cc59a1d0", normalizedSha256: "c6c587f2c81ebcf9883db8288998df2bfa060adfb35c18b5b56777e2cc59a1d0" },
  { role: "harness_result_contract", path: "apps/web/playwright.sw-two-generation-fixture-result.ts", size: 15268, rawSha256: "d64bacd90a1d8f937c8b2bce10173d5c93ab460e123a4f8abef6b5cd8d5bcf1e", normalizedSha256: "d64bacd90a1d8f937c8b2bce10173d5c93ab460e123a4f8abef6b5cd8d5bcf1e" },
  { role: "harness_playwright_config", path: "apps/web/playwright.sw-upgrade.config.ts", size: 1399, rawSha256: "7a4a540a5d9ea0174b4fb6ecab0e2d8abe391ccfc7daf43b950db17e3a98a803", normalizedSha256: "7a4a540a5d9ea0174b4fb6ecab0e2d8abe391ccfc7daf43b950db17e3a98a803" },
  { role: "product_service_worker", path: "apps/web/public/sw.js", size: 104000, rawSha256: "7de3e51d953c6618bed8f10394624acbd405a3de274f11500495357072da2699", normalizedSha256: "7de3e51d953c6618bed8f10394624acbd405a3de274f11500495357072da2699" },
  { role: "product_release_protocol", path: "apps/web/release-protocol.ts", size: 17710, rawSha256: "6dc9a7b59b9bc31bb04b4c084d9cdc893e7593f0d94261244efa3c3f8df061f1", normalizedSha256: "6dc9a7b59b9bc31bb04b4c084d9cdc893e7593f0d94261244efa3c3f8df061f1" },
  { role: "product_failure_phase", path: "apps/web/src/lib/app-failure-phase.ts", size: 748, rawSha256: "4b09aa415ebc7165af51d4cefa0cd02af4ef7cefdbc146e732bea33c4ed04828", normalizedSha256: "4b09aa415ebc7165af51d4cefa0cd02af4ef7cefdbc146e732bea33c4ed04828" },
  { role: "product_write_fence", path: "apps/web/src/lib/release-controller-takeover-write-fence.ts", size: 5682, rawSha256: "c461e6d1ee50964797c3e8dedbee19f7aad7dc64f4b16d59ea54a1c51e46b195", normalizedSha256: "c461e6d1ee50964797c3e8dedbee19f7aad7dc64f4b16d59ea54a1c51e46b195" },
  { role: "product_database_coordinator", path: "apps/web/src/lib/release-database-coordinator.ts", size: 63963, rawSha256: "92e8b616abce0a35552cf609809f39cd5ef5b9cabcb55397fa7b902b96a35db9", normalizedSha256: "92e8b616abce0a35552cf609809f39cd5ef5b9cabcb55397fa7b902b96a35db9" },
  { role: "product_takeover_retry_scheduler", path: "apps/web/src/lib/service-worker-takeover-retry.ts", size: 16694, rawSha256: "846f6de1a4b82fa360bba444749f2e1c80d8354a88a0c4f319765e6030f9a5c2", normalizedSha256: "846f6de1a4b82fa360bba444749f2e1c80d8354a88a0c4f319765e6030f9a5c2" },
  { role: "product_bootstrap_wiring", path: "apps/web/src/main.tsx", size: 76082, rawSha256: "a549109c3e5a586b3f041e7fd69d30c42835bf1aac4a6b3c7b3ee300edad2c54", normalizedSha256: "a549109c3e5a586b3f041e7fd69d30c42835bf1aac4a6b3c7b3ee300edad2c54" },
  { role: "product_mutation_ui", path: "apps/web/src/pages/case-library-page.tsx", size: 79345, rawSha256: "664ee27929d203275373c340d192f2efa2bd93e05cfa86747082b12de7546d5a", normalizedSha256: "664ee27929d203275373c340d192f2efa2bd93e05cfa86747082b12de7546d5a" },
  { role: "harness_artifact_identity", path: "apps/web/sw-two-generation-artifact-identity.ts", size: 26306, rawSha256: "410051869e28b8f741736d0cae98cb93517be16196fe27fb99e97bcacc09a4fe", normalizedSha256: "410051869e28b8f741736d0cae98cb93517be16196fe27fb99e97bcacc09a4fe" },
  { role: "product_build_config", path: "apps/web/vite.config.ts", size: 17010, rawSha256: "1229622d77eb9f1c7cd1168f92be7d6bcf0025ae84b9ad0bc5b0c2ff715dd759", normalizedSha256: "1229622d77eb9f1c7cd1168f92be7d6bcf0025ae84b9ad0bc5b0c2ff715dd759" },
  { role: "harness_build_config", path: "apps/web/vite.sw-upgrade.config.ts", size: 2417, rawSha256: "a032c5703221f42973a745807b7e7f370b13f9ae2c694df2b4ece27ee3f63b81", normalizedSha256: "a032c5703221f42973a745807b7e7f370b13f9ae2c694df2b4ece27ee3f63b81" },
  { role: "product_storage_runtime", path: "packages/storage/src/index.ts", size: 380330, rawSha256: "7f7f7039ecc4417bdc9f9aa10d0e7f644746618d18d243475e9590cc6a9d09dc", normalizedSha256: "7f7f7039ecc4417bdc9f9aa10d0e7f644746618d18d243475e9590cc6a9d09dc" },
  { role: "harness_runner", path: "scripts/run-sw-two-generation-fixture.mjs", size: 7067, rawSha256: "43162cadc11940e13189c4cb036f720f078ef449006ad71e19dd36757e9e24f8", normalizedSha256: "43162cadc11940e13189c4cb036f720f078ef449006ad71e19dd36757e9e24f8" },
  { role: "harness_contract_test", path: "scripts/sw-two-generation-fixture-contract.test.mjs", size: 52562, rawSha256: "54a9eb31a32f3c994bc04b1b6597fd207ca7f5e0e38a4de3469f4036b3b71bfa", normalizedSha256: "54a9eb31a32f3c994bc04b1b6597fd207ca7f5e0e38a4de3469f4036b3b71bfa" }
].map((entry) => Object.freeze(entry)));

export const SW_TWO_GENERATION_FIXTURE_EXPECTED_CRITICAL_SOURCE_SET_SHA256 =
  "2ecd000ad96a68b3f363624640a6a2e9eea5d01fc2626d0ac4b39e02688cfa61" as const;

export type SwTwoGenerationFixtureCriticalSourceIdentity = Readonly<{
  algorithm: typeof SW_TWO_GENERATION_FIXTURE_CRITICAL_SOURCE_ALGORITHM;
  domain: typeof SW_TWO_GENERATION_FIXTURE_CRITICAL_SOURCE_DOMAIN;
  files: readonly Readonly<{
    role: string;
    path: string;
    size: number;
    rawSha256: string;
    normalizedSha256: string;
  }>[];
  canonicalSha256: string;
}>;

const workspaceRoot = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const SHA256_PATTERN = /^[a-f0-9]{64}$/u;

function sha256(value: string | Uint8Array): string {
  return createHash("sha256").update(value).digest("hex");
}

function normalizedSourceSha256(source: string): string {
  return createHash("sha256")
    .update(source.replace(/\r\n?/gu, "\n"))
    .digest("hex");
}

function canonicalSourceSetSha256(files: readonly Readonly<{
  role: string;
  path: string;
  size: number;
  rawSha256: string;
  normalizedSha256: string;
}>[]) {
  return sha256(`${SW_TWO_GENERATION_FIXTURE_CRITICAL_SOURCE_DOMAIN}\0${JSON.stringify(files)}`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return JSON.stringify(Object.keys(value).sort()) === JSON.stringify([...keys].sort());
}

function isContainedPath(root: string, candidate: string): boolean {
  const relative = path.relative(root, candidate);
  return relative !== ""
    && !relative.startsWith(`..${path.sep}`)
    && relative !== ".."
    && !path.isAbsolute(relative);
}

function sameNativePath(left: string, right: string): boolean {
  return process.platform === "win32"
    ? left.toLocaleLowerCase("en-US") === right.toLocaleLowerCase("en-US")
    : left === right;
}

export function loadSwTwoGenerationFixtureCriticalSourceIdentity(
  root = workspaceRoot
): SwTwoGenerationFixtureCriticalSourceIdentity {
  const resolvedRoot = path.resolve(root);
  const realRoot = realpathSync.native(resolvedRoot);
  const seenPaths = new Set<string>();
  const expectedPaths = SW_TWO_GENERATION_FIXTURE_EXPECTED_CRITICAL_SOURCES.map(
    (entry) => entry.path
  );
  if (JSON.stringify(expectedPaths) !== JSON.stringify([...expectedPaths].sort())) {
    throw new Error("SW fixture critical source policy is not in canonical path order.");
  }
  const files = SW_TWO_GENERATION_FIXTURE_EXPECTED_CRITICAL_SOURCES.map((expected) => {
    if (expected.path.includes("\\") || path.posix.normalize(expected.path) !== expected.path) {
      throw new Error(`SW fixture critical source path is not canonical POSIX: ${expected.path}.`);
    }
    const pathKey = expected.path.toLocaleLowerCase("en-US");
    if (seenPaths.has(pathKey)) {
      throw new Error(`SW fixture critical source path is duplicated or case-colliding: ${expected.path}.`);
    }
    seenPaths.add(pathKey);
    const absolutePath = path.resolve(resolvedRoot, ...expected.path.split("/"));
    if (!isContainedPath(resolvedRoot, absolutePath)) {
      throw new Error(`SW fixture critical source escaped the workspace: ${expected.path}.`);
    }
    const sourceStat = lstatSync(absolutePath);
    if (!sourceStat.isFile() || sourceStat.isSymbolicLink()) {
      throw new Error(`SW fixture critical source is not a regular non-symlink file: ${expected.path}.`);
    }
    const realPath = realpathSync.native(absolutePath);
    const expectedRealPath = path.resolve(realRoot, ...expected.path.split("/"));
    if (!isContainedPath(realRoot, realPath) || !sameNativePath(realPath, expectedRealPath)) {
      throw new Error(`SW fixture critical source traversed a link or reparse boundary: ${expected.path}.`);
    }
    const bytes = readFileSync(realPath);
    return Object.freeze({
      role: expected.role,
      path: expected.path,
      size: bytes.byteLength,
      rawSha256: sha256(bytes),
      normalizedSha256: normalizedSourceSha256(bytes.toString("utf8"))
    });
  });
  return Object.freeze({
    algorithm: SW_TWO_GENERATION_FIXTURE_CRITICAL_SOURCE_ALGORITHM,
    domain: SW_TWO_GENERATION_FIXTURE_CRITICAL_SOURCE_DOMAIN,
    files: Object.freeze(files),
    canonicalSha256: canonicalSourceSetSha256(files)
  });
}

export function isExactSwTwoGenerationFixtureCriticalSourceIdentity(
  value: unknown
): value is SwTwoGenerationFixtureCriticalSourceIdentity {
  if (!isRecord(value) || !hasExactKeys(value, ["algorithm", "domain", "files", "canonicalSha256"])) {
    return false;
  }
  if (
    value.algorithm !== SW_TWO_GENERATION_FIXTURE_CRITICAL_SOURCE_ALGORITHM
    || value.domain !== SW_TWO_GENERATION_FIXTURE_CRITICAL_SOURCE_DOMAIN
    || !Array.isArray(value.files)
    || value.files.length !== SW_TWO_GENERATION_FIXTURE_EXPECTED_CRITICAL_SOURCES.length
    || value.canonicalSha256 !== SW_TWO_GENERATION_FIXTURE_EXPECTED_CRITICAL_SOURCE_SET_SHA256
    || !SHA256_PATTERN.test(value.canonicalSha256)
  ) return false;
  for (let index = 0; index < value.files.length; index += 1) {
    const actual = value.files[index];
    const expected = SW_TWO_GENERATION_FIXTURE_EXPECTED_CRITICAL_SOURCES[index];
    if (
      !isRecord(actual)
      || !hasExactKeys(actual, ["role", "path", "size", "rawSha256", "normalizedSha256"])
      || actual.role !== expected.role
      || actual.path !== expected.path
      || actual.size !== expected.size
      || actual.rawSha256 !== expected.rawSha256
      || actual.normalizedSha256 !== expected.normalizedSha256
      || !Number.isSafeInteger(actual.size)
      || actual.size <= 0
      || !SHA256_PATTERN.test(actual.rawSha256)
      || !SHA256_PATTERN.test(actual.normalizedSha256)
    ) return false;
  }
  return canonicalSourceSetSha256(
    value.files as readonly Readonly<{
      role: string;
      path: string;
      size: number;
      rawSha256: string;
      normalizedSha256: string;
    }>[]
  ) === value.canonicalSha256;
}

export function assertSwTwoGenerationFixtureCriticalSourceIdentity(
  value: unknown
): asserts value is SwTwoGenerationFixtureCriticalSourceIdentity {
  if (!isExactSwTwoGenerationFixtureCriticalSourceIdentity(value)) {
    throw new Error("SW two-generation fixture critical source identity drifted.");
  }
}
