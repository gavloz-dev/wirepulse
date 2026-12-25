import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { compileDiagram, convertComposeToWirepulse, parseDiagram } from "../src/index.js";

function checkPort(entry: string, expected: string): void {
  const yaml = `services:\n  app:\n    image: nginx\n    ports:\n${entry}\n`;
  const source = convertComposeToWirepulse(yaml);
  const { spec, errors } = parseDiagram(source);
  assert.deepEqual(errors, []);
  assert.equal(spec.nodes[0].badge, `:${expected}`, entry);
  assert.equal(compileDiagram(source).validation.githubSafe, true);
}

function checkShort(port: string, expected: string): void {
  checkPort(`      - "${port}"`, expected);
}

describe("Compose port badges with interpolation", () => {
  it("displays literal defaults in both short and long syntax", () => {
    checkShort('${WEB_PORT:-8080}:80', "8080");
    checkShort('${WEB_PORT-8080}:80', "8080");
    checkShort('${WEB_PORT:-8080}', "8080");
    checkShort('${WEB_PORT:-8080-8090}:80-90', "8080-8090");
    checkPort("      - target: 5432\n        published: ${DB_PORT:-5432}", "5432");
    checkPort('      - { target: 5432, published: "${DB_PORT-5433}" }', "5433");
  });

  it("keeps unresolved expressions instead of splitting or evaluating them", () => {
    checkShort('${API_PORT}:3000', '${API_PORT}');
    checkShort('${API_PORT:?missing}:3000', '${API_PORT:?missing}');
    checkShort('${API_PORT?missing}:3000', '${API_PORT?missing}');
    checkShort('${API_PORT:?missing: port}:3000', '${API_PORT:?missing: port}');
    checkShort('${API_PORT:+8080}:3000', '${API_PORT:+8080}');
    checkShort('${API_PORT:-$FALLBACK}:3000', '${API_PORT:-$FALLBACK}');
    checkShort('${API_PORT:-}:3000', '${API_PORT:-}');
    checkShort('${API_PORT:-${FALLBACK:-8080}}:80', '${API_PORT:-${FALLBACK:-8080}}');
    checkShort('$${API_PORT:-8080}:80', '$${API_PORT:-8080}');
  });

  it("recognizes ports when other fields also contain interpolation", () => {
    checkShort('127.0.0.1:${WEB_PORT:-8080}:${TARGET:-80}/tcp', "8080");
    checkShort('[::1]:${WEB_PORT:-8080}:80/udp', "8080");
    checkShort('[::1]:${WEB_PORT-8080}:80/sctp', "8080");
    checkShort('${HOST_IP:-127.0.0.1}:${WEB_PORT:-8080}:80', "8080");
    checkShort('8080:${TARGET:-80}', "8080");
    checkPort("      - target: ${TARGET:-3000}\n        published: ${API_PORT:?missing}\n        host_ip: 127.0.0.1\n        protocol: tcp", '${API_PORT:?missing}');
  });

  it("preserves plain, IP-bound, IPv6-bound and long-syntax port badges", () => {
    checkShort("80", "80");
    checkShort("8080:80", "8080");
    checkShort("127.0.0.1:8080:80/tcp", "8080");
    checkShort("[::1]:9090:90/udp", "9090");
    checkShort("8000-8005:90-95", "8000-8005");
    checkPort("      - target: 5432\n        published: 5433\n        host_ip: 127.0.0.1\n        protocol: tcp", "5433");
  });
});
