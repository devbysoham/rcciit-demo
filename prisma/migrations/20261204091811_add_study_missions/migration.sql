-- CreateTable
CREATE TABLE "StudyMission" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'study',
    "scheduledFor" DATETIME NOT NULL,
    "durationMin" INTEGER NOT NULL DEFAULT 45,
    "notes" TEXT,
    "courseId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'scheduled',
    "completedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "StudyMission_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "StudyMission_userId_scheduledFor_idx" ON "StudyMission"("userId", "scheduledFor");
