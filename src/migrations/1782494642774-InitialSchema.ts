import { MigrationInterface, QueryRunner } from "typeorm";

export class InitialSchema1782494642774 implements MigrationInterface {
    name = 'InitialSchema1782494642774'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "users" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "email" character varying NOT NULL, "passwordHash" character varying NOT NULL, "plan" character varying NOT NULL DEFAULT 'free', "stripeCustomerId" character varying, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3" UNIQUE ("email"), CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "links" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "userId" uuid NOT NULL, "slug" character varying NOT NULL, "originalUrl" character varying NOT NULL, "title" character varying, "passwordHash" character varying, "expiresAt" TIMESTAMP WITH TIME ZONE, "clickLimit" integer, "isActive" boolean NOT NULL DEFAULT true, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_54ebf5dec4e16cbf8f22d44caec" UNIQUE ("slug"), CONSTRAINT "PK_ecf17f4a741d3c5ba0b4c5ab4b6" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_54ebf5dec4e16cbf8f22d44cae" ON "links"  ("slug") `);
        await queryRunner.query(`CREATE TABLE "clicks" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "linkId" uuid NOT NULL, "clickedAt" TIMESTAMP NOT NULL DEFAULT now(), "country" character varying, "city" character varying, "device" character varying, "browser" character varying, "os" character varying, "referrer" character varying, "utmSource" character varying, "utmMedium" character varying, "utmCampaign" character varying, CONSTRAINT "PK_7765d7ffdeb0ed2675651020814" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_49986ac5d1499b89da6cbc3b86" ON "clicks"  ("linkId", "clickedAt") `);
        await queryRunner.query(`ALTER TABLE "links" ADD CONSTRAINT "FK_56668229b541edc1d0e291b4c3b" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "clicks" ADD CONSTRAINT "FK_160968a52da8c4ca7ac1032a087" FOREIGN KEY ("linkId") REFERENCES "links"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "clicks" DROP CONSTRAINT "FK_160968a52da8c4ca7ac1032a087"`);
        await queryRunner.query(`ALTER TABLE "links" DROP CONSTRAINT "FK_56668229b541edc1d0e291b4c3b"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_49986ac5d1499b89da6cbc3b86"`);
        await queryRunner.query(`DROP TABLE "clicks"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_54ebf5dec4e16cbf8f22d44cae"`);
        await queryRunner.query(`DROP TABLE "links"`);
        await queryRunner.query(`DROP TABLE "users"`);
    }

}
