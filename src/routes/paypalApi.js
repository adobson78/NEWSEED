// src/routes/paypalApi.js
import express from "express";
import { createOrderServerPriced, captureOrder } from "../payments/paypal.js";
import courses from "../data/courses.js";
import crypto from "crypto";

const router = express.Router();

function newId(prefix) {
  return `${prefix}_${crypto.randomBytes(8).toString("hex")}`;
}

router.post("/api/orders", async (req, res) => {
  try {
    /**
     * Expected body example:
     * {
     *   "cart": [
     *     {"id":"consulting-foundations","quantity":1,"title":"...","notes":"..."},
     *     {"id":"proposal-to-delivery","quantity":2,"source":"upsell"}
     *   ],
     *   "cartMeta": {
     *     "coupon": "WELCOME10",
     *     "customerEmail": "optional@",
     *     "utm": {"source":"...", "campaign":"..."},
     *     "sessionId": "abc"
     *   }
     * }
     *
     * We only trust: id + quantity (and validate them).
     * Everything else is captured for logging / reconciliation (optional).
     */

    const { cart, cartMeta } = req.body || {};
    if (!Array.isArray(cart) || cart.length === 0) {
      return res.status(400).json({ error: "Cart is required." });
    }

    // Build a short “custom id” for internal mapping (NOT sensitive)
    const internalOrderId = newId("nsct");
    const invoiceId = newId("inv"); // optional uniqueness, keep if you want strict reconciliation

    // OPTIONAL: log rich cart info (be careful not to log PAN/card data; you won't have any here)
    console.log("CreateOrder request", {
      internalOrderId,
      cart,
      cartMeta,
      at: new Date().toISOString(),
    });

    const { json, status } = await createOrderServerPriced({
      catalogItems: courses,
      cart: cart.map((x) => ({ id: x.id, quantity: x.quantity })), // TRUSTED subset
      options: {
        currency: "AUD",
        brandName: "NEW SEED CAREER TRAINING",
        referenceId: "courses",
        orderDescription: "Course purchase",
        customId: internalOrderId,
        invoiceId: invoiceId,
      },
    });

    // Attach internal id so the frontend can keep it (optional)
    // If PayPal returns an error object, we still include internalOrderId for debugging.
    res.status(status).json({ ...json, internalOrderId });
  } catch (e) {
    console.error("Failed to create order:", e);
    res.status(500).json({ error: "Failed to create order." });
  }
});

router.post("/api/orders/:orderID/capture", async (req, res) => {
  try {
    const { orderID } = req.params;
    const { json, status } = await captureOrder(orderID);
    res.status(status).json(json);
  } catch (e) {
    console.error("Failed to capture order:", e);
    res.status(500).json({ error: "Failed to capture order." });
  }
});

export default router;
