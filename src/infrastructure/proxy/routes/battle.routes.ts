import {Router} from "../router";
import BattleController from "../controllers/battle.controller";

export class BattleRouter {

    constructor(
        private readonly battleController: BattleController,
    ) {
    }

    register(
        router: Router,
    ) {
        router.post("/battle/init", this.battleController.init.bind(this.battleController));
        router.get("/battle/get", this.battleController.get.bind(this.battleController));
        router.get("/battle/getProperties", this.battleController.getProperties.bind(this.battleController));
        router.post("/battle/connectBot", this.battleController.connectBot.bind(this.battleController));
        router.post("/battle/leave", this.battleController.leave.bind(this.battleController));
    }
}

export default BattleRouter;
