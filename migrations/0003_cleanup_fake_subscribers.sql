-- Migration 0003: Remove synthetic placeholder subscriber rows from Cloudflare D1
-- Preserves all real visitor subscriber records and real unsubscribes.

DELETE FROM documents
WHERE collection = 'subscribers'
  AND (
    lower(id) LIKE 'subscriber\_%\_example\_com' ESCAPE '\'
    OR lower(id) LIKE 'sub\_%\_example\_com' ESCAPE '\'
    OR lower(id) LIKE 'user\_%\_example\_com' ESCAPE '\'
    OR lower(id) LIKE 'demo\_%\_example\_com' ESCAPE '\'
    OR lower(id) LIKE 'sample\_%\_example\_com' ESCAPE '\'
    OR lower(id) LIKE 'fake\_%\_example\_com' ESCAPE '\'
    OR lower(id) = 'test_subscriber_lock_example_com'
    OR lower(id) = 'brandnew_example_com'
    OR lower(json_extract(data, '$.email')) LIKE 'subscriber\_%@example.com' ESCAPE '\'
    OR lower(json_extract(data, '$.email')) LIKE 'sub\_%@example.com' ESCAPE '\'
    OR lower(json_extract(data, '$.email')) LIKE 'user\_%@example.com' ESCAPE '\'
    OR lower(json_extract(data, '$.email')) LIKE 'demo\_%@example.com' ESCAPE '\'
    OR lower(json_extract(data, '$.email')) LIKE 'sample\_%@example.com' ESCAPE '\'
    OR lower(json_extract(data, '$.email')) LIKE 'fake\_%@example.com' ESCAPE '\'
    OR lower(json_extract(data, '$.email')) IN ('test_subscriber_lock@example.com', 'brandnew@example.com')
    OR lower(json_extract(data, '$.email')) NOT LIKE '%@%.%'
  );

DELETE FROM subscribers
WHERE lower(id) LIKE 'subscriber\_%\_example\_com' ESCAPE '\'
  OR lower(id) LIKE 'sub\_%\_example\_com' ESCAPE '\'
  OR lower(id) LIKE 'user\_%\_example\_com' ESCAPE '\'
  OR lower(id) LIKE 'demo\_%\_example\_com' ESCAPE '\'
  OR lower(id) LIKE 'sample\_%\_example\_com' ESCAPE '\'
  OR lower(id) LIKE 'fake\_%\_example\_com' ESCAPE '\'
  OR lower(id) = 'test_subscriber_lock_example_com'
  OR lower(id) = 'brandnew_example_com'
  OR lower(email) LIKE 'subscriber\_%@example.com' ESCAPE '\'
  OR lower(email) LIKE 'sub\_%@example.com' ESCAPE '\'
  OR lower(email) LIKE 'user\_%@example.com' ESCAPE '\'
  OR lower(email) LIKE 'demo\_%@example.com' ESCAPE '\'
  OR lower(email) LIKE 'sample\_%@example.com' ESCAPE '\'
  OR lower(email) LIKE 'fake\_%@example.com' ESCAPE '\'
  OR lower(email) IN ('test_subscriber_lock@example.com', 'brandnew@example.com')
  OR lower(email) NOT LIKE '%@%.%';

DELETE FROM suppression_registry
WHERE lower(email) LIKE 'subscriber\_%@example.com' ESCAPE '\'
  OR lower(email) LIKE 'sub\_%@example.com' ESCAPE '\'
  OR lower(email) LIKE 'user\_%@example.com' ESCAPE '\'
  OR lower(email) LIKE 'demo\_%@example.com' ESCAPE '\'
  OR lower(email) LIKE 'sample\_%@example.com' ESCAPE '\'
  OR lower(email) LIKE 'fake\_%@example.com' ESCAPE '\'
  OR lower(email) IN ('test_subscriber_lock@example.com', 'brandnew@example.com')
  OR lower(email) NOT LIKE '%@%.%';
