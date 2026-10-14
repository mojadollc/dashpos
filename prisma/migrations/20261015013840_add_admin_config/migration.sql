-- CreateTable
CREATE TABLE "admin_config" (
    "id" TEXT NOT NULL DEFAULT '__admin__',
    "config" JSONB NOT NULL DEFAULT '{}',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "admin_config_pkey" PRIMARY KEY ("id")
);
