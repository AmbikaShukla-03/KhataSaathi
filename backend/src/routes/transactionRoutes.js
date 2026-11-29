
const express = require("express");
const mongoose = require("mongoose");
const Transaction = require("../models/Transaction");
const Customer = require("../models/Customer");

const router = express.Router();
// Get dashboard summary
// Get dashboard summary
router.get("/summary", async (req, res) => {
  try {
    const period = ["today", "month", "year"].includes(req.query.period)
      ? req.query.period
      : "today";

    // Indian calendar date and period boundaries (IST = UTC + 05:30).
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(new Date());

    const values = {};
    parts.forEach((part) => {
      values[part.type] = part.value;
    });

    const year = Number(values.year);
    const month = Number(values.month);
    const day = Number(values.day);

    let startYear = year;
    let startMonth = month - 1;
    let startDay = day;

    if (period === "month") startDay = 1;
    if (period === "year") {
      startMonth = 0;
      startDay = 1;
    }

    const startOfPeriod = new Date(
      Date.UTC(startYear, startMonth, startDay, -5, -30)
    );

    let endOfPeriod;
    if (period === "today") {
      endOfPeriod = new Date(startOfPeriod.getTime() + 86400000);
    } else if (period === "month") {
      endOfPeriod = new Date(
        Date.UTC(year, month, 1, -5, -30)
      );
    } else {
      endOfPeriod = new Date(
        Date.UTC(year + 1, 0, 1, -5, -30)
      );
    }

    const [customerCount, totals, periodTotals, periodTransactions] =
      await Promise.all([
        Customer.countDocuments({ isActive: true }),

        Transaction.aggregate([
          {
            $group: {
              _id: null,
              totalUdhaarPaise: {
                $sum: {
                  $cond: [{ $eq: ["$type", "credit"] }, "$amountPaise", 0]
                }
              },
              totalPaymentsPaise: {
                $sum: {
                  $cond: [{ $eq: ["$type", "payment"] }, "$amountPaise", 0]
                }
              }
            }
          }
        ]),

        Transaction.aggregate([
          {
            $match: {
              createdAt: {
                $gte: startOfPeriod,
                $lt: endOfPeriod
              }
            }
          },
          {
            $group: {
              _id: null,
              udhaarPaise: {
                $sum: {
                  $cond: [{ $eq: ["$type", "credit"] }, "$amountPaise", 0]
                }
              },
              collectionPaise: {
                $sum: {
                  $cond: [{ $eq: ["$type", "payment"] }, "$amountPaise", 0]
                }
              },
              transactions: { $sum: 1 }
            }
          }
        ]),

        Transaction.countDocuments({
          createdAt: {
            $gte: startOfPeriod,
            $lt: endOfPeriod
          }
        })
      ]);

    const totalUdhaarPaise = totals[0]?.totalUdhaarPaise || 0;
    const totalPaymentsPaise = totals[0]?.totalPaymentsPaise || 0;
    const udhaarPaise = periodTotals[0]?.udhaarPaise || 0;
    const collectionPaise = periodTotals[0]?.collectionPaise || 0;

    res.status(200).json({
      customerCount,
      totalUdhaar: totalUdhaarPaise / 100,
      totalPayments: totalPaymentsPaise / 100,
      outstanding: (totalUdhaarPaise - totalPaymentsPaise) / 100,
      period,
      periodUdhaar: udhaarPaise / 100,
      periodCollection: collectionPaise / 100,
      periodTransactions,
      todayUdhaar: period === "today" ? udhaarPaise / 100 : undefined,
      todayCollection: period === "today" ? collectionPaise / 100 : undefined,
      todayTransactions: period === "today" ? periodTransactions : undefined
    });
  } catch (error) {
    res.status(500).json({
      message: "Could not load dashboard summary",
      error: error.message
    });
  }
});

// Add udhaar or record a payment

// Add udhaar or record a payment safely
router.post("/", async (req, res) => {
  try {
    const { customerId, clientId, type, amount, note } = req.body;

    if (
      typeof clientId !== "string" ||
      !clientId.trim() ||
      clientId.length > 100
    ) {
      return res.status(400).json({
        message: "A valid client transaction ID is required"
      });
    }

    if (!mongoose.Types.ObjectId.isValid(customerId)) {
      return res.status(400).json({
        message: "Invalid customer ID"
      });
    }

    if (!["credit", "payment"].includes(type)) {
      return res.status(400).json({
        message: "Type must be credit or payment"
      });
    }

    if (
      typeof amount !== "number" ||
      !Number.isFinite(amount) ||
      !Number.isSafeInteger(amount * 100) ||
      amount <= 0
    ) {
      return res.status(400).json({
        message: "Enter a valid amount greater than zero"
      });
    }

    if (note !== undefined && typeof note !== "string") {
      return res.status(400).json({
        message: "Note must be text"
      });
    }

    const amountPaise = Math.round(amount * 100);
    const cleanNote = (note || "").trim();

    // If this transaction was already saved, return the existing record.
    const existing = await Transaction.findOne({
      clientId: clientId.trim()
    });

    if (existing) {
      const sameTransaction =
        existing.customer.toString() === customerId &&
        existing.type === type &&
        existing.amountPaise === amountPaise &&
        existing.note === cleanNote;

      if (!sameTransaction) {
        return res.status(409).json({
          message: "This transaction ID was already used for different details"
        });
      }

      return res.status(200).json({
        message: "Transaction was already recorded",
        transaction: existing,
        duplicate: true
      });
    }

    const customer = await Customer.findOne({
      _id: customerId,
      isActive: true
    });

    if (!customer) {
      return res.status(404).json({
        message: "Customer not found"
      });
    }

    const transaction = await Transaction.create({
      customer: customerId,
      clientId: clientId.trim(),
      type,
      amountPaise,
      note: cleanNote
    });

    return res.status(201).json({
      message: type === "credit"
        ? "Udhaar recorded successfully"
        : "Payment recorded successfully",
      transaction
    });
  } catch (error) {
    // Handle simultaneous retries of the same transaction.
if (error.code === 11000) {
  const existing = await Transaction.findOne({
    clientId: req.body.clientId
  });

  if (existing) {
    const sameTransaction =
      existing.customer.toString() === req.body.customerId &&
      existing.type === req.body.type &&
      existing.amountPaise === Math.round(req.body.amount * 100) &&
      existing.note === (req.body.note || "").trim();

    if (sameTransaction) {
      return res.status(200).json({
        message: "Transaction was already recorded",
        transaction: existing,
        duplicate: true
      });
    }

    return res.status(409).json({
      message: "This transaction ID was already used for different details"
    });
  }

  return res.status(409).json({
    message: "Duplicate transaction ID"
  });
} 
    console.error("Transaction save failed:", error.message);

    return res.status(500).json({
      message: "Could not save transaction"
    });
  }
});


// Get transaction history and balance for one customer
router.get("/customer/:customerId", async (req, res) => {
  try {
    const { customerId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(customerId)) {
      return res.status(400).json({
        message: "Invalid customer ID"
      });
    }

    const customer = await Customer.findOne({
      _id: customerId,
      isActive: true
    });

    if (!customer) {
      return res.status(404).json({
        message: "Customer not found"
      });
    }

    const transactions = await Transaction.find({
      customer: customerId
    }).sort({ createdAt: -1 });

    const balancePaise = transactions.reduce((balance, item) => {
      return balance + (
        item.type === "credit"
          ? item.amountPaise
          : -item.amountPaise
      );
    }, 0);

    res.status(200).json({
      customer,
      balancePaise,
      balance: balancePaise / 100,
      transactions
    });
  } catch (error) {
    res.status(500).json({
      message: "Could not retrieve transaction history",
      error: error.message
    });
  }
});

module.exports = router;

