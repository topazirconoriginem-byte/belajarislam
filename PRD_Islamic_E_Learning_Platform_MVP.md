# PRD --- Islamic E-Learning Platform

**Document:** Product Requirements Document\
**Version:** 1.0 --- MVP\
**Date:** 16 November 2026\
**Status:** Draft for product & engineering alignment

------------------------------------------------------------------------

## 1. Executive Summary

Platform ini adalah **Islamic E-Learning Platform** untuk pembelajaran
Islam secara online, dengan fokus awal pada **belajar membaca Al-Qur'an,
tahsin, tajwid, hafalan, dan kelas-kelas Islam terstruktur**.

Produk bukan sekadar video library dan bukan pula LMS enterprise yang
kompleks. Nilai utamanya adalah menggabungkan:

1.  **Materi belajar mandiri** --- video, audio, PDF, dokumen, dan link.
2.  **Kelas live** --- jadwal kelas dan akses Zoom.
3.  **Progress learning** --- progress kelas dan progress belajar
    mandiri.
4.  **Teacher/ustadz management** --- pengajar dapat mengelola materi
    dan melihat progress peserta.
5.  **Privacy-by-design & auditability** --- pengumpulan data minimal,
    consent/versioning, audit trail, privacy request, access control,
    dan retention.
6.  **Simple onboarding** --- email/password atau Google Sign-In tanpa
    KYC yang tidak diperlukan.

MVP harus membuktikan satu learning loop:

> **Discover → Register → Enroll → Learn independently → Join live class
> → Practice → Track progress → Complete course**

------------------------------------------------------------------------

# 2. Product Vision

### Vision

Menjadi platform belajar Islam online yang membuat pembelajaran
**terstruktur, mudah diakses, konsisten, dan dapat dipantau
progress-nya** tanpa mengumpulkan data pribadi yang tidak diperlukan.

### Product Promise

> **Belajar Islam secara terarah, dari mana saja, dengan materi yang
> jelas, kelas live, dan progress yang terlihat.**

### Initial Beachhead

Fokus awal:

-   Belajar membaca Al-Qur'an dari dasar
-   Tahsin
-   Tajwid
-   Tahfidz/hafalan
-   Kelas Islam dasar

Expansion setelah product-market fit:

-   Bahasa Arab
-   Sirah
-   Fiqih
-   Akidah/Akhlaq
-   Parenting Islami
-   Kajian tematik
-   Program intensif Ramadan

------------------------------------------------------------------------

# 3. Problem Statement

Pembelajaran agama online sering tersebar pada:

-   video YouTube,
-   WhatsApp group,
-   Zoom,
-   Google Drive,
-   PDF,
-   chat personal dengan pengajar.

Masalah yang muncul:

1.  Peserta sulit mengetahui urutan belajar.
2.  Materi dan jadwal live class tersebar.
3.  Tidak ada satu tempat untuk melihat progress.
4.  Pengajar sulit memonitor progress peserta.
5.  Peserta sulit mengetahui apa yang harus dipelajari berikutnya.
6.  Platform dapat mengumpulkan terlalu banyak data pribadi yang
    sebenarnya tidak dibutuhkan.
7.  Bukti aktivitas dan pemrosesan data sulit diaudit.

Platform ini menyatukan learning journey ke dalam satu experience.

------------------------------------------------------------------------

# 4. Goals & Non-Goals

## 4.1 Goals

MVP harus:

-   menyediakan landing page publik;
-   menyediakan katalog course;
-   memungkinkan user mendaftar dengan email/password;
-   memungkinkan user mendaftar/login menggunakan Google;
-   menyediakan course detail;
-   menyediakan enrollment;
-   menyediakan learning room;
-   menyediakan video, audio, PDF, dan attachment;
-   menyediakan live class;
-   menyimpan Zoom URL;
-   menyediakan progress kelas;
-   menyediakan progress belajar mandiri;
-   menyediakan progress keseluruhan;
-   memungkinkan teacher mengelola materi dan kelas;
-   memungkinkan admin mengelola user/course/content;
-   menyediakan privacy notice;
-   merekam consent dan versi dokumen;
-   menyediakan audit trail;
-   menyediakan privacy/data request workflow;
-   menerapkan data minimization;
-   menerapkan role-based access control.

## 4.2 Non-Goals untuk MVP

Tidak termasuk MVP:

-   marketplace multi-instructor;
-   payment gateway kompleks;
-   subscription billing;
-   native mobile application;
-   AI tutor;
-   AI tajwid/makhraj scoring;
-   automatic voice recognition;
-   social network;
-   discussion forum kompleks;
-   gamification kompleks;
-   blockchain certificate;
-   built-in video conferencing;
-   SCORM/xAPI;
-   advanced recommendation engine;
-   affiliate system;
-   revenue sharing engine;
-   advanced CRM.

------------------------------------------------------------------------

# 5. Target Users

## 5.1 Learner

Orang yang ingin belajar Islam secara online.

Use cases:

-   belajar mengaji dari nol;
-   belajar tahsin;
-   belajar tajwid;
-   mengikuti kelas live;
-   mengulang materi;
-   melihat progress;
-   mengetahui kelas berikutnya.

## 5.2 Teacher / Ustadz / Ustadzah

Pengajar yang membuat dan menyampaikan course.

Use cases:

-   membuat module;
-   upload materi;
-   membuat lesson;
-   membuat jadwal kelas;
-   memasukkan Zoom link;
-   melihat daftar peserta;
-   melihat progress;
-   memberikan catatan sederhana kepada peserta.

## 5.3 Admin

Operator platform.

Use cases:

-   mengelola users;
-   mengelola teachers;
-   mengelola courses;
-   mengelola enrollment;
-   mengelola content;
-   melihat progress;
-   melihat audit log;
-   menangani privacy request.

## 5.4 Compliance/Admin Privacy

Pada MVP dapat berupa role terpisah atau permission khusus di dalam
Admin.

Use cases:

-   melihat audit log;
-   menangani data access request;
-   menangani correction request;
-   menangani deletion request;
-   menangani consent withdrawal;
-   mengelola versi Privacy Notice;
-   export audit evidence.

------------------------------------------------------------------------

# 6. Product Architecture

``` text
PUBLIC LANDING
      |
      +-----------------------+
      |                       |
 EMAIL AUTH              GOOGLE AUTH
      |                       |
      +-----------+-----------+
                  |
             USER ACCOUNT
                  |
        +---------+---------+
        |                   |
    COURSE CATALOG       PROFILE
        |
     ENROLLMENT
        |
   LEARNING ROOM
        |
   +----+-------------+
   |                  |
SELF LEARNING      LIVE CLASS
   |                  |
Video/Audio/PDF      Schedule
Attachment           Zoom URL
   |                  |
   +--------+---------+
            |
       PROGRESS ENGINE
            |
     +------+------+------+
     |             |      |
Self Learning   Class   Overall
Progress        Progress Progress

Cross-cutting:
Authentication
Authorization
Privacy
Consent
Audit Trail
Data Retention
Security
```

------------------------------------------------------------------------

# 7. Landing Page Requirements

## 7.1 Hero

Elements:

-   Brand/logo
-   Headline
-   Supporting statement
-   Primary CTA: **Mulai Belajar**
-   Secondary CTA: **Lihat Program**
-   Login

Suggested copy:

> **Belajar Islam dengan Terarah, dari Mana Saja.**

> Materi terstruktur, kelas live, dan perjalanan belajar yang bisa kamu
> ikuti selangkah demi selangkah.

## 7.2 Course/Program Section

Display:

-   course thumbnail;
-   title;
-   short description;
-   instructor;
-   duration;
-   level;
-   number of modules;
-   live class indicator;
-   price/free status.

## 7.3 How It Works

1.  Pilih program.
2.  Belajar materi mandiri.
3.  Ikuti kelas live.
4.  Latihan.
5.  Pantau progress.

## 7.4 Instructor Section

Menampilkan:

-   name;
-   short bio;
-   teaching specialization.

Jangan menampilkan data pribadi yang tidak diperlukan.

## 7.5 FAQ

Minimal:

-   Apakah bisa belajar dari HP?
-   Apakah ada kelas live?
-   Apakah materi bisa dipelajari ulang?
-   Bagaimana cara bergabung ke Zoom?
-   Bagaimana progress dihitung?
-   Apakah ada sertifikat?
-   Bagaimana data pribadi saya digunakan?

## 7.6 Footer

Required:

-   Privacy Notice
-   Terms & Conditions
-   Contact
-   Support
-   Copyright

------------------------------------------------------------------------

# 8. Authentication & Onboarding

## 8.1 Authentication Methods

### Email/password

Fields:

-   full_name;
-   email;
-   password.

Optional:

-   phone/WhatsApp.

### Google Sign-In

MVP menggunakan OAuth/OpenID Connect provider.

Data yang disimpan hanya atribut yang diperlukan untuk account:

-   provider;
-   provider subject/user ID;
-   email;
-   display name.

Tidak boleh mengambil Google profile data tambahan tanpa kebutuhan yang
jelas.

## 8.2 Verification

Email registration:

1.  User submit registration.
2.  System creates pending account.
3.  Verification email/OTP.
4.  User verifies.
5.  Account becomes active.

Google Sign-In:

-   identity assertion dari provider divalidasi;
-   account dibuat/linked;
-   user masuk ke platform.

## 8.3 Learning Onboarding

Setelah account dibuat:

> **Apa yang ingin kamu pelajari?**

Options:

-   Belajar Mengaji
-   Tahsin
-   Tajwid
-   Hafalan
-   Kajian Islam
-   Bahasa Arab

Learning interest diperlakukan sebagai data yang hanya dikumpulkan jika
dibutuhkan untuk product experience.

## 8.4 Data Minimization

Default user profile:

``` text
id
full_name
email
phone (optional)
auth_provider
created_at
updated_at
status
```

Tidak dikumpulkan secara default:

-   NIK;
-   KTP;
-   alamat lengkap;
-   tanggal lahir;
-   gender;
-   biometrik;
-   lokasi presisi;
-   data keluarga;
-   data kesehatan.

------------------------------------------------------------------------

# 9. Course Model

Course terdiri dari:

``` text
Course
  |
  +-- Module
        |
        +-- Lesson
        |     |
        |     +-- Video
        |     +-- Audio
        |     +-- PDF
        |     +-- Document
        |     +-- External Link
        |
        +-- Live Class
              |
              +-- Schedule
              +-- Zoom URL
              +-- Attachment
```

## 9.1 Course Fields

-   id
-   title
-   slug
-   description
-   thumbnail
-   level
-   category
-   instructor
-   estimated_duration
-   status
-   published_at
-   created_at
-   updated_at

Status:

-   draft
-   published
-   archived

## 9.2 Module Fields

-   id
-   course_id
-   title
-   description
-   sequence
-   status

## 9.3 Lesson Fields

-   id
-   module_id
-   title
-   type
-   description
-   content_url/content_reference
-   sequence
-   estimated_duration
-   is_required
-   status

Types:

-   video
-   audio
-   document
-   pdf
-   external_link
-   practice

------------------------------------------------------------------------

# 10. Content Management

Teacher/Admin dapat:

-   create lesson;
-   edit lesson;
-   reorder lesson;
-   upload material;
-   replace material;
-   archive material.

Supported MVP content:

-   MP4/video reference;
-   MP3/audio reference;
-   PDF;
-   PPT/PPTX;
-   DOC/DOCX;
-   XLS/XLSX;
-   external URL.

## 10.1 Content Security

File storage harus:

-   private by default;
-   accessible through authorized user;
-   protected from public listing;
-   use signed/temporary URL when applicable;
-   have upload size limits;
-   validate file type;
-   scan files where feasible.

------------------------------------------------------------------------

# 11. Live Class

Live class adalah event pembelajaran yang menggunakan external video
conferencing provider.

MVP provider:

**Zoom**

Fields:

``` text
id
course_id
module_id
title
description
start_at
end_at
timezone
zoom_url
meeting_id (optional)
passcode (optional)
instructor_id
status
created_at
updated_at
```

Status:

-   scheduled
-   live
-   completed
-   cancelled

## 11.1 Student View

``` text
LIVE CLASS

Tahsin — Makharijul Huruf
Saturday, 21 November
19:00–20:30 WIB

Instructor
Ustadz/Ustadzah ...

[ JOIN ZOOM ]
```

## 11.2 Security

Zoom URL hanya ditampilkan kepada enrolled learners dan authorized
staff.

Do not expose Zoom meeting credentials on public course pages.

------------------------------------------------------------------------

# 12. Progress Engine

Progress memiliki minimal tiga dimensi.

## 12.1 Self-Learning Progress

Mengukur lesson/material yang ditandai completed.

Formula MVP:

``` text
Self Learning Progress =
completed required self-learning items
/
total required self-learning items
× 100
```

## 12.2 Class Progress

Mengukur live sessions yang completed/attended sesuai business rule.

MVP awal:

``` text
Class Progress =
completed required class sessions
/
total required class sessions
× 100
```

Attendance verification dapat dikembangkan kemudian.

## 12.3 Practice Progress

Jika practice tersedia:

``` text
Practice Progress =
completed required practices
/
total required practices
× 100
```

## 12.4 Overall Progress

Default MVP:

``` text
Overall =
(Self Learning × 50%)
+
(Class × 50%)
```

Jika practice sudah digunakan sebagai komponen course:

``` text
Overall =
(Self Learning × 40%)
+
(Class × 40%)
+
(Practice × 20%)
```

Weight harus configurable per course pada tahap berikutnya.

## 12.5 Progress Event

Contoh:

``` text
LESSON_STARTED
LESSON_COMPLETED
MATERIAL_OPENED
CLASS_JOINED
CLASS_COMPLETED
PRACTICE_COMPLETED
COURSE_COMPLETED
```

------------------------------------------------------------------------

# 13. Student Dashboard

Dashboard harus menjawab:

1.  Saya sedang belajar apa?
2.  Progress saya berapa?
3.  Apa yang harus saya lakukan berikutnya?
4.  Kapan kelas berikutnya?
5.  Di mana materi saya?

Example:

``` text
MY LEARNING

Tahsin Al-Qur'an — Level 1
██████████░░░░ 67%

Self Learning       75%
Live Class           60%

NEXT
Makharijul Huruf
Saturday, 19:00 WIB

[ JOIN CLASS ]

CONTINUE LEARNING
Lesson 8 — Mad Thabi'i
[ CONTINUE ]
```

------------------------------------------------------------------------

# 14. Teacher Dashboard

Teacher dapat melihat:

``` text
MY COURSES

Tahsin Level 1
45 learners

Average Progress
68%
```

Student list:

``` text
Learner          Self    Class    Overall
Ahmad            80%     75%      78%
Budi             55%     50%      53%
Siti             90%     100%     95%
```

Teacher dapat melihat individual learning progress.

Teacher notes:

``` text
Student Note
"Perlu mengulang latihan makharijul huruf."
```

Teacher notes harus dianggap sebagai data yang terkait dengan learner
dan tunduk pada access control, retention, dan privacy policy.

------------------------------------------------------------------------

# 15. Admin Dashboard

## User Management

-   list users;
-   search;
-   filter;
-   activate/deactivate;
-   view account metadata;
-   view enrollment.

## Course Management

-   create;
-   edit;
-   publish;
-   archive;
-   assign instructor.

## Content Management

-   upload;
-   replace;
-   archive;
-   reorder.

## Live Class Management

-   schedule;
-   edit;
-   cancel;
-   Zoom URL management.

## Progress Management

-   course progress;
-   learner progress;
-   export operational report.

## Privacy Management

-   privacy requests;
-   consent records;
-   privacy notice versions;
-   retention status.

## Audit Management

-   audit log search;
-   filter;
-   export;
-   access control.

------------------------------------------------------------------------

# 16. Privacy & UU PDP Requirements

> **Important:** This PRD is a product/technical requirements document,
> not legal advice. Final legal compliance should be reviewed against
> the applicable Indonesian laws/regulations and the organization's
> actual processing activities.

Primary baseline:

**UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi.**

The platform should implement privacy-by-design based on the law's
principles of limited/specific, lawful and transparent processing;
purpose limitation; data accuracy; security; accountability; and respect
for data subject rights.

Relevant requirements include:

-   user rights to access/copy personal data;
-   correction/update;
-   deletion/termination of processing subject to applicable rules;
-   withdrawal of consent;
-   restriction of processing;
-   recording of processing activities;
-   protection against unauthorized access;
-   high-risk processing assessment where applicable.

The platform must not assume that a single checkbox solves every legal
basis. Each processing purpose should have a documented legal basis and
appropriate notice.

Official source: UU No. 27 Tahun 2022, JDIH Kemkomdigi.

------------------------------------------------------------------------

# 17. Privacy Notice

Privacy Notice must explain at minimum, as applicable:

-   identity/contact of data controller;
-   purposes of processing;
-   types of personal data;
-   legal basis;
-   retention period;
-   processing period;
-   data subject rights;
-   relevant third-party processors;
-   international transfer information where applicable;
-   contact channel for privacy requests.

The UI should link to the current version.

Example:

``` text
Privacy Notice
Version 1.0
Effective: 16 November 2026

[Read Privacy Notice]
```

------------------------------------------------------------------------

# 18. Consent Management

Consent should be versioned and auditable.

Data model:

``` text
ConsentRecord
--------------------------
id
user_id
consent_type
document_type
document_version
purpose
accepted_at
withdrawn_at
status
source
ip_address
user_agent
created_at
```

Important:

-   never overwrite historical consent;
-   create a new record/version;
-   record withdrawal separately;
-   preserve evidence required for audit;
-   do not bundle unrelated optional marketing consent with required
    service processing.

Example consent types:

-   privacy_notice_acknowledgement;
-   marketing_email;
-   marketing_whatsapp;
-   recording_consent, if applicable.

------------------------------------------------------------------------

# 19. Audit Trail

The platform must maintain an immutable or tamper-evident audit trail
for relevant activities.

Examples:

``` text
USER_CREATED
USER_LOGIN
GOOGLE_LOGIN
EMAIL_VERIFIED

PRIVACY_NOTICE_VIEWED
CONSENT_ACCEPTED
CONSENT_WITHDRAWN

PROFILE_UPDATED
DATA_ACCESS_REQUESTED
DATA_CORRECTION_REQUESTED
DATA_DELETION_REQUESTED

COURSE_ENROLLED
LESSON_STARTED
LESSON_COMPLETED

LIVE_CLASS_CREATED
LIVE_CLASS_UPDATED
ZOOM_LINK_ACCESSED

ADMIN_USER_VIEWED
ADMIN_DATA_EXPORTED
ADMIN_PERMISSION_CHANGED

FILE_UPLOADED
FILE_REPLACED
FILE_DELETED
```

Audit log fields:

``` text
id
timestamp
actor_id
actor_role
action
object_type
object_id
purpose
result
ip_address
user_agent
metadata
```

Avoid storing sensitive content inside audit logs unnecessarily.

------------------------------------------------------------------------

# 20. Privacy Center

User menu:

``` text
ACCOUNT
  |
  +-- Profile
  +-- Security
  +-- Privacy
```

Privacy Center:

``` text
MY PRIVACY

Personal Data
[ View ]

Privacy Notice
Version 1.1
[ View ]

Consent History
[ View ]

Activity / Processing History
[ View ]

[ Request My Data ]

[ Request Correction ]

[ Request Deletion ]

[ Withdraw Optional Consent ]
```

The system must route requests into an auditable workflow.

------------------------------------------------------------------------

# 21. Data Subject Request Workflow

MVP request types:

-   access;
-   correction;
-   deletion;
-   consent withdrawal;
-   restriction.

Workflow:

``` text
REQUEST CREATED
      ↓
IDENTITY / ACCOUNT VALIDATION
      ↓
ADMIN REVIEW
      ↓
PROCESSING
      ↓
DECISION
      ↓
USER NOTIFIED
      ↓
REQUEST CLOSED
```

Each request has:

``` text
request_id
user_id
request_type
submitted_at
status
assigned_to
completed_at
resolution
audit_reference
```

SLA handling must be configurable according to applicable law/policy.

------------------------------------------------------------------------

# 22. Data Retention

Each data category should have a defined retention rule.

Example policy matrix:

  -----------------------------------------------------------------------
  Data                    Purpose                 Retention
  ----------------------- ----------------------- -----------------------
  Account data            Account operation       While account active +
                                                  defined post-account
                                                  period

  Enrollment              Course delivery         Defined business/legal
                                                  period

  Progress                Learning record         Defined course/account
                                                  period

  Consent record          Compliance evidence     Defined
                                                  legal/compliance period

  Audit log               Security/compliance     Defined
                                                  security/compliance
                                                  period

  Temporary files         Processing              Short defined period

  Marketing consent       Marketing               Until withdrawn/expired

  Zoom recordings         Learning                Only if explicitly
                                                  needed
  -----------------------------------------------------------------------

Retention periods must be finalized by legal/compliance based on actual
business requirements.

System should support automated retention jobs.

------------------------------------------------------------------------

# 23. Security Requirements

## Authentication

-   password hashing using modern password hashing algorithm;
-   secure session management;
-   email verification;
-   OAuth/OIDC validation for Google;
-   rate limiting;
-   brute-force protection;
-   optional MFA in later phase.

## Authorization

RBAC roles:

``` text
STUDENT
TEACHER
ADMIN
PRIVACY_ADMIN
SUPER_ADMIN
```

Principle:

> Least privilege.

Teacher cannot access unrelated users' private account data.

Student cannot access other students.

Privacy Admin cannot modify course content unless explicitly permitted.

## Data Security

-   TLS in transit;
-   encryption at rest where supported;
-   secrets in secret manager/environment configuration;
-   no secrets in source code;
-   database access restricted;
-   storage bucket private;
-   signed URLs for protected content;
-   regular backup;
-   backup access control.

------------------------------------------------------------------------

# 24. Children / Minor Users

The platform may eventually be used by children for Quran learning.

Therefore MVP should not casually assume every learner is an adult.

If child users are supported:

-   define age/eligibility policy;
-   implement appropriate parent/guardian workflow where required;
-   minimize child data;
-   avoid unnecessary precise location;
-   avoid unnecessary profiling;
-   provide child-appropriate privacy communication;
-   restrict teacher/admin access;
-   define recording policy for live classes;
-   ensure vendors/processors used by the platform support applicable
    child protection requirements.

Indonesia's current electronic-system child protection framework
includes restrictions against encouraging children to disclose more
personal data than necessary and requirements for providers working with
third parties. This must be incorporated into the detailed
legal/compliance design if minors are in scope.

Relevant source: PP No. 17 Tahun 2025.

------------------------------------------------------------------------

# 25. Zoom Integration

MVP can avoid a full Zoom API integration.

Phase 1:

Admin/Teacher manually inputs:

``` text
zoom_url
meeting_id
passcode
```

Platform displays a secure Join button to authorized learners.

Phase 2:

Zoom API integration:

-   automatically create meetings;
-   synchronize schedule;
-   attendance;
-   recording metadata;
-   meeting status.

Do not store Zoom recording by default unless required.

------------------------------------------------------------------------

# 26. Notifications

MVP:

### Email

-   account verification;
-   enrollment confirmation;
-   class reminder;
-   password reset;
-   privacy request status.

### WhatsApp

Optional future phase.

Do not send marketing messages without appropriate legal basis/consent.

------------------------------------------------------------------------

# 27. Search & Discovery

MVP:

-   search course title;
-   category filter;
-   level filter;
-   instructor filter.

Example categories:

-   Mengaji
-   Tahsin
-   Tajwid
-   Tahfidz
-   Bahasa Arab
-   Akidah
-   Fiqih
-   Sirah
-   Kajian

------------------------------------------------------------------------

# 28. Accessibility

Minimum:

-   readable typography;
-   sufficient contrast;
-   keyboard navigation;
-   semantic HTML;
-   captions for video where available;
-   transcripts for important audio/video where feasible;
-   accessible form labels;
-   screen-reader-friendly controls.

For Quran content, Arabic text rendering must support proper RTL
behavior and suitable fonts.

------------------------------------------------------------------------

# 29. Arabic/Quran Content Requirements

The platform should support:

-   Arabic RTL;
-   Indonesian LTR;
-   mixed Arabic + Indonesian content;
-   Quran verses with appropriate formatting;
-   audio recitation;
-   lesson-level pronunciation notes;
-   downloadable/streamable learning material.

The product must distinguish between:

1.  **Original educational content**
2.  **Quran text**
3.  **Hadith/quoted religious sources**
4.  **Teacher interpretation/commentary**

Content governance should ensure religious content is reviewed by
qualified subject-matter reviewers.

------------------------------------------------------------------------

# 30. Content Governance

Each course should have:

``` text
Course
  |
  +-- Instructor
  +-- Reviewer
  +-- Version
  +-- Publication Status
```

Statuses:

-   Draft
-   In Review
-   Approved
-   Published
-   Archived

Only authorized users can publish content.

For sensitive religious content, recommended workflow:

``` text
Teacher creates
      ↓
Content review
      ↓
Approved
      ↓
Published
```

------------------------------------------------------------------------

# 31. Course Completion

MVP completion criteria configurable per course.

Example:

``` text
Required Self Learning >= 80%
Required Class >= 80%
Required Practice >= 70%
```

If all conditions are met:

``` text
COURSE COMPLETED
```

Certificate is explicitly **P1**, not required for MVP.

------------------------------------------------------------------------

# 32. Analytics

MVP operational analytics:

### Platform

-   total learners;
-   active learners;
-   course enrollments;
-   completion rate;
-   average progress.

### Course

-   enrollments;
-   active learners;
-   self-learning progress;
-   class progress;
-   completion.

### Teacher

-   courses;
-   learners;
-   average progress.

Do not build invasive behavioral profiling.

Analytics should be aggregated where individual-level data is not
required.

------------------------------------------------------------------------

# 33. Core Data Model

``` text
User
 ├── AuthIdentity
 ├── ConsentRecord
 ├── Enrollment
 ├── Progress
 ├── DataRequest
 └── AuditEvent

Course
 ├── Module
 │    ├── Lesson
 │    │    └── ContentAsset
 │    └── LiveClass
 ├── Instructor
 └── Enrollment

Progress
 ├── LessonProgress
 ├── ClassProgress
 └── CourseProgress

Privacy
 ├── PrivacyNoticeVersion
 ├── ConsentRecord
 ├── DataRequest
 ├── RetentionPolicy
 └── AuditEvent
```

------------------------------------------------------------------------

# 34. Suggested Database Tables

## Core

-   users
-   auth_identities
-   roles
-   user_roles
-   courses
-   course_instructors
-   modules
-   lessons
-   content_assets
-   enrollments
-   lesson_progress
-   live_classes
-   class_progress
-   course_progress

## Privacy

-   privacy_notice_versions
-   consent_records
-   data_requests
-   retention_policies
-   audit_events

## Optional

-   teacher_notes
-   practice_items
-   practice_attempts
-   notifications

------------------------------------------------------------------------

# 35. Example API Surface

## Auth

``` text
POST /auth/register
POST /auth/login
POST /auth/logout
POST /auth/verify-email
POST /auth/forgot-password
GET  /auth/google
GET  /auth/google/callback
```

## Courses

``` text
GET  /courses
GET  /courses/:id
POST /admin/courses
PATCH /admin/courses/:id
POST /admin/courses/:id/publish
```

## Learning

``` text
GET  /my/courses
GET  /my/courses/:id
POST /lessons/:id/start
POST /lessons/:id/complete
GET  /my/courses/:id/progress
```

## Live Classes

``` text
GET  /my/live-classes
GET  /my/live-classes/:id
POST /admin/live-classes
PATCH /admin/live-classes/:id
```

## Privacy

``` text
GET  /privacy/notice/current
GET  /me/consents
POST /me/consents
POST /me/privacy-requests
GET  /me/privacy-requests
```

## Admin Audit

``` text
GET /admin/audit-events
GET /admin/data-requests
```

------------------------------------------------------------------------

# 36. Acceptance Criteria --- MVP

## Landing

-   [ ] User can access landing page without login.
-   [ ] User can view available programs.
-   [ ] Privacy Notice and Terms are accessible.
-   [ ] CTA to register/login works.

## Registration

-   [ ] User can register with email.
-   [ ] Email verification works.
-   [ ] User can login with Google.
-   [ ] Duplicate email is handled safely.
-   [ ] Required fields are minimal.
-   [ ] Privacy acknowledgement is recorded where applicable.

## Course

-   [ ] Admin can create course.
-   [ ] Admin can create modules.
-   [ ] Teacher can create lessons if authorized.
-   [ ] Materials can be attached.
-   [ ] Course can be published.
-   [ ] Published course is visible on catalog.

## Learning

-   [ ] Student can open video.
-   [ ] Student can play audio.
-   [ ] Student can open/download authorized PDF.
-   [ ] Student can open lesson attachment.
-   [ ] Student can mark required lesson complete.
-   [ ] Progress updates correctly.

## Live Class

-   [ ] Admin/teacher can create live class.
-   [ ] Schedule is visible to enrolled students.
-   [ ] Zoom URL is hidden from public users.
-   [ ] Student can click Join Zoom.
-   [ ] Completed class can be recorded in progress according to course
    rules.

## Progress

-   [ ] Self-learning progress calculated.
-   [ ] Class progress calculated.
-   [ ] Overall progress calculated.
-   [ ] Student sees progress.
-   [ ] Teacher sees authorized student progress.

## Privacy

-   [ ] Privacy Notice has version.
-   [ ] Consent/acknowledgement is versioned.
-   [ ] Consent history is preserved.
-   [ ] Audit events are recorded.
-   [ ] User can submit data request.
-   [ ] Admin can process request.
-   [ ] Access to personal data is role-controlled.
-   [ ] Data retention policy exists for each relevant category.
-   [ ] Deletion/retention jobs can be implemented.

## Security

-   [ ] Passwords are never stored in plaintext.
-   [ ] Protected files are not publicly accessible.
-   [ ] Role authorization is enforced server-side.
-   [ ] Audit logs cannot be modified by normal admin.
-   [ ] Secrets are not stored in source code.
-   [ ] Rate limiting exists on authentication endpoints.

------------------------------------------------------------------------

# 37. MVP Priority

## P0 --- Must Have

### Public

-   Landing page
-   Course catalog
-   Course detail
-   Privacy Notice
-   Terms

### Authentication

-   Email/password
-   Google Sign-In
-   Email verification
-   Password reset

### Learning

-   Course
-   Module
-   Lesson
-   Video
-   Audio
-   PDF
-   Attachment
-   Enrollment
-   Learning room
-   Live class
-   Zoom link
-   Progress

### Admin/Teacher

-   Course management
-   Content management
-   Live class management
-   Learner management
-   Progress view

### Privacy/Security

-   Data minimization
-   Privacy notice versioning
-   Consent/acknowledgement
-   Audit trail
-   Privacy request
-   RBAC
-   Retention policy
-   Secure storage

## P1 --- Next

-   Quiz
-   Assignment
-   Practice scoring
-   Certificate
-   Attendance integration
-   Zoom API
-   Recording management
-   Email automation
-   WhatsApp notification
-   Teacher notes
-   Parent/guardian account
-   Advanced analytics

## P2 --- Scale

-   Mobile app
-   AI tutor
-   AI recitation analysis
-   Voice recognition
-   Gamification
-   Community
-   Marketplace
-   Subscription
-   Affiliate
-   Multi-tenant organization
-   Advanced recommendation engine

------------------------------------------------------------------------

# 38. Recommended MVP User Journey

## Learner

``` text
Landing
  ↓
View Course
  ↓
Register / Google
  ↓
Privacy Acknowledgement
  ↓
Enroll
  ↓
My Learning
  ↓
Start Lesson
  ↓
Complete Material
  ↓
Join Live Class
  ↓
Practice
  ↓
Track Progress
  ↓
Complete Course
```

## Teacher

``` text
Login
  ↓
Create Course
  ↓
Create Module
  ↓
Create Lesson
  ↓
Upload Material
  ↓
Schedule Live Class
  ↓
Add Zoom Link
  ↓
Publish
  ↓
Monitor Learners
```

## Admin

``` text
Login
  ↓
Manage Users
Manage Courses
Manage Teachers
Manage Enrollment
Manage Privacy
Manage Audit
```

------------------------------------------------------------------------

# 39. Product Principles

1.  **Learning first** --- setiap fitur harus membantu proses belajar.
2.  **Simple by default** --- jangan membuat LMS kompleks jika belum
    dibutuhkan.
3.  **Data minimization** --- jangan meminta data hanya karena sistem
    mampu meminta.
4.  **Privacy by design** --- privacy dibangun ke architecture, bukan
    hanya Privacy Policy.
5.  **Auditable by default** --- aktivitas penting harus dapat
    ditelusuri.
6.  **Teacher-friendly** --- pengajar tidak boleh membutuhkan skill
    teknis untuk membuat kelas.
7.  **Mobile-first** --- mayoritas learner harus dapat belajar dari
    smartphone.
8.  **Content quality matters** --- materi agama harus memiliki
    governance dan review.
9.  **Progress must be meaningful** --- progress harus merepresentasikan
    pembelajaran, bukan sekadar page views.
10. **External services are replaceable** --- Zoom harus menjadi
    integration layer, bukan ketergantungan arsitektural.

------------------------------------------------------------------------

# 40. Success Metrics

## Acquisition

-   Landing → registration conversion
-   Registration → enrollment conversion

## Activation

-   \% learners who start first lesson
-   Time to first lesson
-   \% learners joining first live class

## Engagement

-   Weekly active learners
-   Lessons completed
-   Live class attendance
-   Self-learning completion

## Learning

-   Course completion rate
-   Average completion time
-   Drop-off per module
-   Progress distribution

## Teacher

-   Course creation time
-   Content publishing time
-   Active teachers
-   Learner monitoring usage

## Trust & Privacy

-   Privacy requests resolved within policy SLA
-   Unauthorized access incidents
-   Audit log completeness
-   Consent evidence completeness
-   Data deletion/retention job success rate

------------------------------------------------------------------------

# 41. Technical Direction

A practical MVP stack may be:

``` text
Frontend
Next.js / React

Backend
Next.js server / Node.js API

Database
PostgreSQL

Authentication
Managed Auth / OAuth-OIDC

Storage
Private object storage

Email
Transactional email provider

Live Class
Zoom

Hosting
Managed cloud platform

Monitoring
Application monitoring + security logging
```

Exact vendors are implementation decisions and should be evaluated
against security, data-processing agreements, data residency/transfer
requirements, cost, and operational maturity.

------------------------------------------------------------------------

# 42. Compliance Evidence Package

The product should be capable of producing an audit evidence package
containing:

``` text
1. Data Inventory
2. Processing Purpose Matrix
3. Legal Basis Matrix
4. Privacy Notice Versions
5. Consent Records
6. Data Retention Matrix
7. Data Subject Request Records
8. Access Control Matrix
9. Audit Logs
10. Vendor/Processor Register
11. Security Controls
12. Incident Records
13. DPIA / PDP Impact Assessment where required
14. Data Flow Diagram
15. Backup & Recovery Policy
```

This turns compliance from a document-only exercise into an operational
control system.

------------------------------------------------------------------------

# 43. Data Processing Register

Recommended structure:

  -------------------------------------------------------------------------------------------------------------
  Processing   Data          Purpose               Legal Basis  Retention           Processor        Risk
  Activity                                                                                           
  ------------ ------------- --------------------- ------------ ------------------- ---------------- ----------
  Account      Name, email   Account               To be        Defined policy      Auth provider    Low
  creation                                         determined                                        

  Course       Account +     Course delivery       To be        Defined policy      LMS              Low
  enrollment   enrollment                          determined                                        

  Live class   Account       Class delivery        To be        Defined policy      Zoom             Medium
               metadata                            determined                                        

  Marketing    Email/phone   Marketing             Consent      Until               Messaging        Medium
                                                   where        withdrawal/policy   provider         
                                                   applicable                                        

  Audit        Activity      Security/compliance   To be        Defined policy      Infrastructure   Medium
               metadata                            determined                                        
  -------------------------------------------------------------------------------------------------------------

Legal basis must be determined by the responsible legal/compliance
function based on the actual processing.

------------------------------------------------------------------------

# 44. Definition of Done --- MVP

The MVP is considered ready when:

### Product

-   End-to-end learner journey works.
-   At least one real course can be published.
-   Learner can complete a full learning cycle.
-   Teacher can manage course and live class.
-   Admin can manage users/content.

### Privacy

-   Privacy Notice published.
-   Data inventory exists.
-   Processing purposes documented.
-   Consent/acknowledgement is recorded where applicable.
-   User privacy request workflow works.
-   Retention rules documented.
-   Audit trail works.

### Security

-   RBAC tested.
-   Protected content access tested.
-   Authentication security tested.
-   Secrets managed securely.
-   Backup/restore tested.
-   Audit logs protected from ordinary modification.

### Content

-   At least one reviewed course is available.
-   Quran/Islamic content has responsible reviewer.
-   Arabic/RTL rendering works.
-   Audio/video playback works on mobile.

------------------------------------------------------------------------

# 45. Open Decisions Before Build

These decisions should be finalized before implementation:

1.  Brand/product name.
2.  Target audience: adults only vs family/children.
3.  Free vs paid course for MVP.
4.  Whether phone/WhatsApp is mandatory or optional.
5.  Whether live class uses Zoom only.
6.  Whether recordings are stored.
7.  Whether certificate is needed in launch.
8.  Course completion rules.
9.  Teacher approval process.
10. Religious content review process.
11. Exact retention periods.
12. Legal basis for each processing activity.
13. Cloud/vendor choices and processor agreements.
14. Whether a formal DPIA is required based on actual processing risk.
15. Privacy contact/complaint channel.
16. Data breach/incident response process.

------------------------------------------------------------------------

# 46. MVP Product Definition

The MVP is successful if a learner can:

> **Find an Islamic course → create an account with minimal personal
> data → enroll → access structured video/audio/PDF materials → join a
> scheduled Zoom class → complete learning activities → see class and
> self-learning progress → finish the course.**

At the same time, the organization can:

> **Manage courses and teachers → control access → maintain privacy
> records → respond to data subject requests → demonstrate relevant
> processing history through audit trails.**

This is the minimum viable product boundary.

------------------------------------------------------------------------

## Sources / Regulatory Baseline

-   **UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi**,
    especially principles of processing, data subject rights, consent,
    processing records, security, and high-risk processing assessment.
    Official JDIH Kemkomdigi:
    https://jdih.komdigi.go.id/produk_hukum/view/id/832/t/undangundang%2Bnomor%2B27%2Btahun%2B2022
-   **PP No. 17 Tahun 2025** concerning governance of electronic systems
    in child protection, relevant if children are within the platform's
    target users. Official JDIH Kemkomdigi:
    https://jdih.komdigi.go.id/produk_hukum/unduh/id/965/t/peraturan%2Bpemerintah%2Bnomor%2B17%2Btahun%2B2025

> Regulatory requirements should be validated against the final business
> model, processing activities, target age groups, vendors/processors,
> and applicable implementing regulations before production launch.
