-- DICT-PROJECT-v3 MySQL schema (MongoDB -> MySQL migration)
-- Database: gps_camera_db

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- Create the database (optional; safe if already exists)
CREATE DATABASE IF NOT EXISTS `gps_camera_db`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `gps_camera_db`;

-- =========================
-- users
-- =========================
CREATE TABLE IF NOT EXISTS `users` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `role` ENUM('ADMIN','EMPLOYEE') NOT NULL,
  `employeeNo` VARCHAR(50) NOT NULL,
  `fullName` VARCHAR(255) NOT NULL,
  `email` VARCHAR(255) NOT NULL,
  `cpNumber` VARCHAR(50) NOT NULL DEFAULT '',
  `position` VARCHAR(255) NOT NULL DEFAULT '',
  `projects` TEXT NOT NULL,
  `branch` VARCHAR(255) NOT NULL DEFAULT '',
  `status` ENUM('ACTIVE','INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  `passwordHash` VARCHAR(255) NOT NULL,
  `theme` ENUM('light','dark') NOT NULL DEFAULT 'light',
  `pendingEmail` VARCHAR(255) NOT NULL DEFAULT '',
  `emailVerificationCode` VARCHAR(20) NOT NULL DEFAULT '',
  `emailVerificationExpires` DATETIME NULL DEFAULT NULL,
  `createdAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_employeeNo` (`employeeNo`),
  UNIQUE KEY `uq_users_email` (`email`),
  KEY `idx_users_role` (`role`),
  KEY `idx_users_status` (`status`),
  KEY `idx_users_createdAt` (`createdAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =========================
-- projects
-- =========================
CREATE TABLE IF NOT EXISTS `projects` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(255) NOT NULL,
  `designation` VARCHAR(255) NULL,
  `createdBy` INT NULL,
  `createdAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_projects_name` (`name`),
  KEY `idx_projects_createdBy` (`createdBy`),
  KEY `idx_projects_createdAt` (`createdAt`),
  CONSTRAINT `fk_projects_createdBy_users`
    FOREIGN KEY (`createdBy`) REFERENCES `users` (`id`)
    ON DELETE SET NULL
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =========================
-- captures (a.k.a. reports)
-- =========================
CREATE TABLE IF NOT EXISTS `captures` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `employeeId` INT NOT NULL,
  `projectId` VARCHAR(64) NOT NULL DEFAULT '',
  `projectName` VARCHAR(255) NOT NULL DEFAULT '',
  `imageUrl` VARCHAR(512) NOT NULL,
  `lat` DECIMAL(10,7) NOT NULL,
  `lng` DECIMAL(10,7) NOT NULL,
  `address` TEXT NOT NULL,
  `capturedAt` DATETIME NOT NULL,
  `createdAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_captures_employeeId` (`employeeId`),
  KEY `idx_captures_capturedAt` (`capturedAt`),
  KEY `idx_captures_createdAt` (`createdAt`),
  CONSTRAINT `fk_captures_employee_users`
    FOREIGN KEY (`employeeId`) REFERENCES `users` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =========================
-- (Extra) designations (used by existing admin routes)
-- =========================
CREATE TABLE IF NOT EXISTS `designations` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(255) NOT NULL,
  `createdAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_designations_name` (`name`),
  KEY `idx_designations_createdAt` (`createdAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

