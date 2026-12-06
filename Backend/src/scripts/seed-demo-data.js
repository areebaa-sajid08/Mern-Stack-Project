export function parseCsv(contents) {
    const text = contents.replace(/^\uFEFF/, "");
    const rows = [];
    let row = [];
    let field = "";
    let insideQuotes = false;

    for (let index = 0; index < text.length; index += 1) {
        const character = text[index];

        if (insideQuotes) {
            if (character === '"' && text[index + 1] === '"') {
                field += '"';
                index += 1;
            } else if (character === '"') {
                insideQuotes = false;
            } else {
                field += character;
            }
            continue;
        }

        if (character === '"' && field === "") {
            insideQuotes = true;
        } else if (character === ",") {
            row.push(field);
            field = "";
        } else if (character === "\n" || character === "\r") {
            if (character === "\r" && text[index + 1] === "\n") index += 1;
            row.push(field);
            field = "";
            if (row.some(value => value !== "")) rows.push(row);
            row = [];
        } else {
            field += character;
        }
    }

    if (insideQuotes) throw new Error("CSV contains an unterminated quoted field");
    if (field !== "" || row.length > 0) {
        row.push(field);
        if (row.some(value => value !== "")) rows.push(row);
    }

    const [headerRow, ...dataRows] = rows;
    if (!headerRow?.length) throw new Error("CSV is empty or missing a header row");
    const headers = headerRow.map(header => header.trim());
    if (new Set(headers).size !== headers.length || headers.some(header => !header)) {
        throw new Error("CSV header names must be non-empty and unique");
    }

    return dataRows.map((values, rowIndex) => {
        if (values.length !== headers.length) {
            throw new Error(`CSV row ${rowIndex + 2} has ${values.length} fields; expected ${headers.length}`);
        }
        return Object.fromEntries(headers.map((header, index) => [header, values[index].trim()]));
    });
}

export function isTruthyCsvValue(value) {
    return ["1", "true", "yes", "y"].includes(String(value ?? "").trim().toLowerCase());
}

export function mapImportedBookingStatus(status) {
    const mapped = {
        Pending: { status: "pending" },
        "In Progress": { status: "in_progress" },
        Completed: { status: "completed" },
        Cancelled: { status: "cancelled" },
        "No-show": { status: "cancelled", reason: "No-show" }
    };
    return mapped[status] || null;
}

function providerRank(provider, counts) {
    return (counts.get(provider.provider_id) || 0);
}

function compareProviders(counts) {
    return (first, second) => providerRank(second, counts) - providerRank(first, counts)
        || first.provider_id.localeCompare(second.provider_id);
}

export function selectProviderSample(providers, services, bookings, customerIds) {
    const counts = new Map();
    const serviceIds = new Set(services.map(service => service.service_id));
    for (const booking of bookings) {
        if (customerIds.has(booking.customer_id)) {
            counts.set(booking.provider_id, (counts.get(booking.provider_id) || 0) + 1);
        }
    }

    const eligibleProviders = providers.filter(provider => serviceIds.has(provider.service_id));
    const selectedVerified = [];
    const selectedIds = new Set();
    const rank = compareProviders(counts);

    for (const service of services) {
        if (selectedVerified.length === 18) break;
        const provider = eligibleProviders
            .filter(candidate => candidate.service_id === service.service_id
                && isTruthyCsvValue(candidate.verified)
                && !selectedIds.has(candidate.provider_id))
            .sort(rank)[0];
        if (!provider) continue;
        selectedVerified.push(provider);
        selectedIds.add(provider.provider_id);
    }

    const verifiedCandidates = eligibleProviders
        .filter(provider => isTruthyCsvValue(provider.verified) && !selectedIds.has(provider.provider_id))
        .sort(rank);
    for (const provider of verifiedCandidates) {
        if (selectedVerified.length === 18) break;
        selectedVerified.push(provider);
        selectedIds.add(provider.provider_id);
    }

    if (selectedVerified.length < 18) {
        throw new Error(`Expected 18 verified sample providers, found ${selectedVerified.length}`);
    }

    const selectedPending = eligibleProviders
        .filter(provider => !isTruthyCsvValue(provider.verified) && !selectedIds.has(provider.provider_id))
        .sort(rank)
        .slice(0, 3);
    if (selectedPending.length < 3) {
        throw new Error(`Expected 3 unverified sample providers, found ${selectedPending.length}`);
    }

    return { selectedVerified, selectedPending, providerBookingCounts: counts };
}
