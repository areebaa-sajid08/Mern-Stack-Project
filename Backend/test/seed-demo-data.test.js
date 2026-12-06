import assert from "node:assert/strict";
import test from "node:test";
import {
    isTruthyCsvValue,
    mapImportedBookingStatus,
    parseCsv,
    selectProviderSample
} from "../src/scripts/seed-demo-data.js";

test("demo CSV parser handles BOM, quoted delimiters, escaped quotes, and embedded newlines", () => {
    const records = parseCsv('\uFEFFid,name,note\r\n1,"A, B","She said ""hello"""\r\n2,Example,"two\nlines"\r\n');

    assert.deepEqual(records, [
        { id: "1", name: "A, B", note: 'She said "hello"' },
        { id: "2", name: "Example", note: "two\nlines" }
    ]);
});

test("demo CSV parser rejects malformed rows and duplicate headers", () => {
    assert.throws(() => parseCsv("id,name\n1"), /expected 2/);
    assert.throws(() => parseCsv("id,id\n1,2"), /non-empty and unique/);
    assert.throws(() => parseCsv('id,note\n1,"unfinished'), /unterminated quoted field/);
});

test("imported booking statuses and fraud flags are mapped explicitly", () => {
    assert.deepEqual(mapImportedBookingStatus("Pending"), { status: "pending" });
    assert.deepEqual(mapImportedBookingStatus("No-show"), { status: "cancelled", reason: "No-show" });
    assert.equal(mapImportedBookingStatus("Unknown"), null);
    assert.equal(isTruthyCsvValue("1"), true);
    assert.equal(isTruthyCsvValue("TRUE"), true);
    assert.equal(isTruthyCsvValue("0"), false);
});

test("provider sample selection covers catalog services and returns 18 verified plus 3 pending", () => {
    const services = Array.from({ length: 17 }, (_value, index) => ({
        service_id: `S${String(index + 1).padStart(3, "0")}`
    }));
    const providers = services.map((service, index) => ({
        provider_id: `P${String(index + 1).padStart(4, "0")}`,
        service_id: service.service_id,
        category: index < 6 ? "Home Services" : "Health",
        verified: "True"
    }));
    providers.push(
        { provider_id: "P0099", service_id: "S001", category: "Home Services", verified: "True" },
        { provider_id: "P0100", service_id: "S001", category: "Home Services", verified: "False" },
        { provider_id: "P0101", service_id: "S002", category: "Home Services", verified: "False" },
        { provider_id: "P0102", service_id: "S003", category: "Home Services", verified: "False" }
    );

    const bookings = [
        { customer_id: "C1", provider_id: "P0099" },
        { customer_id: "C1", provider_id: "P0099" }
    ];
    const sample = selectProviderSample(providers, services, bookings, new Set(["C1"]));

    assert.equal(sample.selectedVerified.length, 18);
    assert.equal(new Set(sample.selectedVerified.map(provider => provider.provider_id)).size, 18);
    assert.equal(sample.selectedPending.length, 3);
    assert.deepEqual(
        new Set(sample.selectedVerified.map(provider => provider.service_id)),
        new Set(services.map(service => service.service_id))
    );
    assert.ok(sample.selectedVerified.some(provider => provider.provider_id === "P0099"));
    assert.ok(sample.selectedPending.every(provider => provider.verified === "False"));
});
