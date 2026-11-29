
const mongoose = require("mongoose");

const customerSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Customer name is required"],
      trim: true,
      maxlength: 100
    },

    phone: {
      type: String,
      trim: true,
      default: "",
      maxlength: 15
    },

    address: {
      type: String,
      trim: true,
      default: "",
      maxlength: 250
    },

    notes: {
      type: String,
      trim: true,
      default: "",
      maxlength: 500
    },

    isActive: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model("Customer", customerSchema);
