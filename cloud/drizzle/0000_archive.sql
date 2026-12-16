CREATE TABLE IF NOT EXISTS records (
  owner TEXT NOT NULL, id TEXT NOT NULL, version INTEGER NOT NULL,
  blobkey TEXT NOT NULL, metadata TEXT NOT NULL,
  PRIMARY KEY(owner,id)
);
