import assert from "node:assert/strict";
import test from "node:test";
import { listServices } from "../src/controllers/sahulat-catalog.controller.js";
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
