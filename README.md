NexusMap is a a decoupled web application for creating and editing private, hierarchical mind maps. It combines a Laravel API, a React and TypeScript single page application, and PostgreSQL data storage. The architecture emphasizes secure session authentication, consistent tree mutations, conflict safe autosave, responsive canvas interactions, and testable domain boundaries.

I built NexusMap as a standalone full stack mind map application with a versioned Laravel REST API and a React and TypeScript frontend. The API provides cookie based authentication, private map ownership, UUID based resources, hierarchical node editing, atomic batch position updates, recursive subtree deletion, and optimistic revision control. 

The frontend provides an interactive SVG and HTML canvas with pan, zoom, multi selection, drag operations, undo and redo, viewport culling, keyboard access, autosave, and explicit conflict recovery. The application is deployed on cPanel with LiteSpeed, PHP 8.4, and PostgreSQL 16.

-Technology Stack At A Glance-

Backend - PHP 8.4, Laravel 13.34	Versioned JSON API, business actions, policies, validation, resources, transactions

Authentication - Laravel Sanctum 4.3	Cookie based SPA sessions, CSRF protection, secure cross subdomain authentication

Database - PostgreSQL 16 - UUID entities, hierarchical parent relationships, JSONB styling, constraints, locks, recursive CTE queries

Frontend - React 19.3, TypeScript 6.0 - Component UI, strict domain types, accessible editor interactions, immutable state updates

Routing and data	React Router 7.18, TanStack Query 5.104 - SPA routing, server state, authenticated map listing and loading

Client state - Zustand 5.0 - Independent document, interaction, UI, and synchronization stores per editor session

Validation - Zod 4.6	Runtime validation and normalization of API responses before editor hydration

Styling - Tailwind CSS 4.3, CSS design tokens	Responsive application styling with separate theme and canvas mechanics

Build tooling - Vite 8.3, npm, Composer	Typed production builds, lazy editor chunking, reproducible locked dependencies

Testing- PHPUnit 12, Vitest 4, Playwright 1.63	Backend feature tests, frontend unit tests, and Chromium end to end flows

Production - LiteSpeed, private Laravel core, static SPA delivery, route fallback, deployment caching

Backend API
The backend uses modern, strongly typed PHP and separates transport concerns from business logic. Controllers delegate mutations to dedicated Actions, reads to Queries, authorization to Policies, validation to Form Requests, and serialization to API Resources. API routes are grouped under version 1 so future contract changes can be introduced without replacing the current endpoints.

•  Laravel Eloquent models represent users, mind maps, and nodes, with UUIDs used for public map and node identifiers.

•  Mind map creation and root node creation occur in one database transaction at revision 1.

•  A centralized mutation service locks the target map row with SELECT FOR UPDATE, checks the expected revision, and advances the revision once per successful write.

•  Node reparenting validates the ancestor path inside the locked transaction so a node cannot become a child of its own descendant.

•  Subtree deletion uses a recursive PostgreSQL common table expression to collect and delete descendants in one statement.

•  Position batches are validated for map ownership and written atomically with PostgreSQL JSON record expansion.

•  Snapshot reads return map metadata and a flat node array suitable for efficient client side normalization.

Data Model And Consistency

The node hierarchy uses a clear parent_id relationship within each map. Every node stores dynamic x and y coordinates, ordering, content, and JSON styling. Database foreign keys, unique indexes, check constraints, transactions, pessimistic row locking, and revision conflicts protect ownership and prevent partial or stale writes.

Authentication And Security

•  Laravel Sanctum provides stateful cookie authentication for the browser application.

•  CSRF cookies and XSRF request headers protect state changing operations.

•  CORS uses an exact production origin allowlist and permits credentials only for the NexusMap frontend.

•  Policies and owner scoped queries prevent one account from reading or modifying another account's maps or nodes.

•  Passwords use Laravel's secure hashing layer, validation rules enforce strong input, and authentication endpoints are rate limited.

•  Production sessions and cache data are stored in the database; secure, HttpOnly cookies are shared only across the required application subdomains.

Frontend Application

The frontend is a static React single page application written in strict TypeScript. The editor keeps durable document state separate from transient camera and gesture state. A pure geometry engine handles coordinate conversion, connector paths, bounds, and spatial queries without depending on React or the DOM.

•  React Router handles the authenticated map library, UUID canvas routes, local demo scenes, and browser refresh fallback.

•  TanStack Query manages remote map data, while Zustand stores isolate document history, selection and tools, camera gestures, and save status.

•  The canvas combines semantic HTML nodes with SVG connectors and supports pan, anchored zoom, drag, marquee selection, multi node movement, touch gestures, keyboard shortcuts, and undo or redo.

•  A replaceable spatial index and viewport culling keep offscreen topics out of the DOM while preserving visible crossing connectors and keyboard access through an outline.

•  A save coordinator batches edits, tracks server revisions, retries safe failures, preserves drafts, and requires explicit resolution when another client has already changed the map.

•  Zod validates server payloads before they become editor state, reducing the risk of malformed data reaching the canvas engine.

•  CSS design tokens separate visual themes from fixed canvas geometry, so colors and typography can change without shifting node positions or edges.

Testing And Quality Controls

The project uses tests at the domain, HTTP, rendering, and browser levels. Backend feature tests exercise authentication, ownership, validation, transaction rollback, revision conflicts, deep tree cycles, cross map injection, recursive deletion, and coordinate persistence. Frontend tests cover geometry, state history, API transport, runtime validation, autosave, conflict recovery, culling, keyboard input, touch behavior, 

Responsive layouts, and full save and reload flows.

Backend tests - PHPUnit - Feature and integration tests against Laravel routes, policies, actions, and PostgreSQL behavior

Frontend tests - Vitest - Pure TypeScript units for geometry, state, commands, persistence, codecs, and HTTP behavior

Browser tests - Playwright	Production build flows for canvas interaction, accessibility, persistence, refresh, and conflicts

Code quality - Laravel Pint, ESLint, TypeScript	PHP formatting, frontend linting, strict compilation, and import boundary checks

Production Architecture
The frontend and API are deployed as separate applications and domains. Vite produces static frontend assets, while LiteSpeed serves the SPA with history fallback rules. 

Only Laravel's public entrypoint is exposed under the API domain; the application core, dependencies, environment file, logs, sessions, and cache remain outside the web root. Composer installs optimized production dependencies, Laravel caches configuration and routes, and HTTPS and security headers are enforced at the web server layer.

•  Frontend domain  nexusmap.enlau.dev
•  API domain  api.nexusmap.enlau.dev
•  PHP runtime  CloudLinux PHP 8.4 with OPcache and PostgreSQL support
•  Database server  PostgreSQL 16
•  Deployment model  static frontend bundle plus private Laravel application core
Engineering Highlights
•  Designed a decoupled API and SPA architecture with an explicit, versioned HTTP contract.
•  Implemented safe hierarchical tree mutations with cycle detection and recursive SQL operations.
•  Combined optimistic client revisions with pessimistic database locking to prevent silent overwrite during concurrent editing.
•  Built a responsive canvas engine with separate durable and transient state, command history, spatial indexing, and culling.
•  Implemented secure browser sessions across frontend and API subdomains using Sanctum, CSRF protection, CORS allowlisting, and ownership policies.
