//shabbat.router
import { Router } from 'express';
import { shabbatController } from "../controllers/shabbat.controller";
import { authMiddleware } from '../middlewares/authMiddleware';
import { analyticsController } from '../controllers/analytics.controller';

const router = Router();
router.get('/', authMiddleware, shabbatController.getAllShabbat);
// router.get('/decision', authMiddleware, shabbatController.getShabbatDecision);
router.get('/decision', shabbatController.getShabbatDecision);
router.get('/decision', authMiddleware, shabbatController.getShabbatDecision);
router.post('/plan', authMiddleware, shabbatController.savePlan);
router.get('/analytics/weekly-active',analyticsController.getWeeklyActiveAccounts);

//לצורך בדיקות- להחליף בין השורות
// router.get('/', shabbatController.getAllShabbat);

router.get('/location-shares',authMiddleware,shabbatController.getMyLocationShares);

router.delete('/location-shares/:accountBId', shabbatController.deleteMyLocationShare);


export default router;

