
const express = require("express");

const {
  generatePeriods,
  getAllContributionPeriods,
  getMyContributionPeriods,
  getContributionPeriodById,
} = require("../controllers/contributionPeriodController");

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

router.get("/my", getMyContributionPeriods);

// --------------------------------------------------
// ADMIN-ONLY ROUTES
// --------------------------------------------------

router.use(authorizeRoles("admin"));

// Generate periods for all active members.
router.post("/generate", generatePeriods);

// Get all periods with optional filters.
router.get("/", getAllContributionPeriods);

// Get a specific period.
router.get("/:id", getContributionPeriodById);

module.exports = router;
