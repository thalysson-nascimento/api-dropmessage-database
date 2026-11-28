BEGIN;
ALTER TABLE "dating-profile" ADD COLUMN "relationshipGoals" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
UPDATE "dating-profile" SET "relationshipGoals" = ARRAY["relationshipGoal"] WHERE "relationshipGoal" <> '';
ALTER TABLE "dating-profile" ADD CONSTRAINT "dating_profile_relationship_goals_max_three" CHECK (cardinality("relationshipGoals") <= 3);
COMMIT;
