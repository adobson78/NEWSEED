// src/routes/checkout.js
import express from "express";
import brand from "../config/brand.js";
import courses from "../data/courses.js";
import { generateClientToken } from "../payments/paypal.js";

const router = express.Router();

router.get("/checkout/:id", async (req, res) => {
  const course = courses.find(c => c.id === req.params.id);
  if (!course) return res.status(404).send("Course not found");

  const clientToken = await generateClientToken();

  res.render("checkout", {
    brand,
    course,
    paypal: {
      clientId: process.env.PAYPAL_CLIENT_ID,
      clientToken
    }
  });
});

router.get("/checkout/success", (req, res) => {
  res.render("success", { brand, courseTitle: req.query.course || "your course" });
});

router.get("/checkout/cancel", (req, res) => {
  res.render("cancel", { brand });
});

export default router;
