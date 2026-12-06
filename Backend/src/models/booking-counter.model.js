import mongoose from "mongoose";

const bookingCounterSchema = new mongoose.Schema({
    _id: { type: String, required: true },
    sequence: { type: Number, default: 0 }
});

export default mongoose.model("BookingCounter", bookingCounterSchema);
