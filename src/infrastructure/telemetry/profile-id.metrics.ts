import {getMeter, type Meter} from "@shared/otel";
import type {
    ProfileIdLookupObserver,
    ProfileIdLookupResult,
} from "../../application/use-cases/profile/get-profile-id-by-user";

/** orchestration.profile_id.lookup{result}: miss + failed — сколько раз вызван profile.getByUser (TASK-30). */
export class ProfileIdMetrics implements ProfileIdLookupObserver {
    private readonly counter;

    constructor(meter: Meter = getMeter()) {
        this.counter = meter.createCounter("orchestration.profile_id.lookup", {
            description: "Запросы id профиля для /battle/*",
        });

        for (const result of ["hit", "miss", "failed"]) {
            this.counter.add(0, {result});
        }
    }

    lookup(result: ProfileIdLookupResult): void {
        this.counter.add(1, {result});
    }
}

export default ProfileIdMetrics;
