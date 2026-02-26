import express from "express";
import brand from "../config/brand.js";
import courses from "../data/courses.js";

const router = express.Router();

router.get("/", (req, res) => res.render("index", { brand, courses }));
router.get("/courses", (req, res) => res.render("courses", { brand, courses }));

router.get("/courses/:id", (req, res) => {
  const course = courses.find((c) => c.id === req.params.id);
  if (!course) return res.status(404).send("Course not found");
  res.render("course", { brand, course });
});

router.get("/terms", (req, res) => res.render("terms", { brand }));
router.get("/returns", (req, res) => res.render("returns", { brand }));
router.get("/contact", (req, res) => res.render("contact", { brand }));

export default router;
