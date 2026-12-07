import assert from "node:assert/strict";
import test from "node:test";
import { isValidServiceImageFile, listServices } from "../src/controllers/sahulat-catalog.controller.js";
import serviceModel from "../src/models/services.model.js";

test("public catalog returns active services only from verified active providers", async t => {
    const services = [
        {
            _id: "active-service",
            provider: { name: "Verified provider", isActive: true, providerProfile: { verificationStatus: "verified" } }
        },
        {
            _id: "inactive-provider-service",
            provider: { name: "Inactive provider", isActive: false, providerProfile: { verificationStatus: "verified" } }
        },
        {
            _id: "pending-provider-service",
            provider: { name: "Pending provider", isActive: true, providerProfile: { verificationStatus: "pending" } }
        }
    ];
    let providerSelect = "";
    const query = {
        populate(path, fields) {
            const options = typeof path === "string" ? { path, select: fields } : path;
            if (options.path === "provider") {
                providerSelect = options.select;
                for (const service of services) {
                    if (!options.select.split(/\s+/).includes("isActive")) {
                        delete service.provider.isActive;
                    }
                }
            }
            return this;
        },
        sort() {
            return this;
        },
        limit() {
            return this;
        },
        async lean() {
            return services;
        }
    };
    const originalFind = serviceModel.find;
    serviceModel.find = () => query;
    t.after(() => {
        serviceModel.find = originalFind;
    });

    let response;
    await listServices({ query: {} }, {
        json(payload) {
            response = payload;
            return payload;
        }
    });

    assert.ok(providerSelect.split(/\s+/).includes("isActive"));
    assert.deepEqual(response.data.map(service => service._id), ["active-service"]);
});

test("isValidServiceImageFile validates JPEG, PNG, and WebP magic bytes", () => {
    const jpeg = { mimetype: "image/jpeg", buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0]) };
    const png = { mimetype: "image/png", buffer: Buffer.from("89504e470d0a1a0a0000000d", "hex") };
    const webp = { mimetype: "image/webp", buffer: Buffer.from("RIFF1234WEBP", "ascii") };
    const fakeJpeg = { mimetype: "image/jpeg", buffer: Buffer.from("not-an-image", "ascii") };

    assert.equal(isValidServiceImageFile(jpeg), true);
    assert.equal(isValidServiceImageFile(png), true);
    assert.equal(isValidServiceImageFile(webp), true);
    assert.equal(isValidServiceImageFile(fakeJpeg), false);
    assert.equal(isValidServiceImageFile(null), false);
});
