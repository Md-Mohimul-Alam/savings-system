
const express = require("express");

const {
  addContributionPayment,
  getAllContributionPayments,
  getMyContributionPayments,
  reverseContributionPayment,
} = require("../controllers/contributionPaymentController");

const {
  protect,
} = require("../middleware/authMiddleware");

const {
  dataScopeMiddleware,
} = require("../middleware/dataScopeMiddleware");

const {
  authorizeRoles,
} = require("../middleware/roleMiddleware");

const {
  auditMiddleware,
} = require("../middleware/auditMiddleware");

const router = express.Router();

// --------------------------------------------------
// GLOBAL MIDDLEWARE
// --------------------------------------------------

router.use(protect);
router.use(dataScopeMiddleware);
router.use(auditMiddleware);

// --------------------------------------------------
// MEMBER ROUTES
// --------------------------------------------------

// Authenticated member can view their own payment history.
router.get("/my", getMyContributionPayments);

// --------------------------------------------------
// ADMIN-ONLY ROUTES
// --------------------------------------------------

router.use(authorizeRoles("admin"));

// Get all contribution payments.
router.get("/", getAllContributionPayments);

// Record a new contribution payment.
router.post("/", addContributionPayment);

// Reverse an existing payment.
router.patch("/:id/reverse", reverseContributionPayment);

module.exports = router;
