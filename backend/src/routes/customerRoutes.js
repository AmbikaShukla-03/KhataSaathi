
const express = require("express");
const Customer = require("../models/Customer");

const router = express.Router();

// Add a new customer
router.post("/", async (req, res) => {
  try {
    const { name, phone, address, notes } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({
        message: "Customer name is required"
      });
    }

    const customer = await Customer.create({
      name,
      phone,
      address,
      notes
    });

    res.status(201).json({
      message: "Customer added successfully",
      customer
    });
  } catch (error) {
    res.status(500).json({
      message: "Could not add customer",
      error: error.message
    });
  }
});

// Get all customers
router.get("/", async (req, res) => {
  try {
    const customers = await Customer.find({ isActive: true })
      .sort({ createdAt: -1 });

    res.status(200).json({
      count: customers.length,
      customers
    });
  } catch (error) {
    res.status(500).json({
      message: "Could not retrieve customers",
      error: error.message
    });
  }
});

module.exports = router;
