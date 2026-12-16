-- One ASR passage or one OCR observation per row. Ownership always comes from media_files.
CREATE TABLE knowledge_segments (
  media_id BIGINT NOT NULL,
  segment_no INT UNSIGNED NOT NULL,
  line_no INT UNSIGNED NOT NULL COMMENT '0 = ASR, 1..n = OCR in frame order',
  start_ms BIGINT NOT NULL,
  end_ms BIGINT NOT NULL,
  body LONGTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_ci NOT NULL,
  PRIMARY KEY (media_id, segment_no, line_no),
  CONSTRAINT fk_knowledge_media FOREIGN KEY (media_id) REFERENCES media_files(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Backfill only reusable media context. Goal-specific results can contain generated text.
INSERT INTO knowledge_segments (media_id, segment_no, line_no, start_ms, end_ms, body)
SELECT c.media_id, s.seq, 0, s.t0, s.t1, TRIM(s.speech)
FROM agent_checkpoints c JOIN media_files m ON m.id = c.media_id
JOIN JSON_TABLE(IF(c.checkpoint_key='media:context' AND JSON_VALID(c.payload), c.payload, '{}'),
  '$.segments[*]' COLUMNS(
    seq FOR ORDINALITY, t0 BIGINT PATH '$.startMs', t1 BIGINT PATH '$.endMs',
    speech LONGTEXT PATH '$.transcript'
  )) s ON TRUE
WHERE c.checkpoint_key='media:context' AND s.t0 >= 0 AND s.t1 > s.t0 AND TRIM(s.speech) <> '';

INSERT INTO knowledge_segments (media_id, segment_no, line_no, start_ms, end_ms, body)
SELECT c.media_id, s.seq, s.line_num, s.t0, s.t1, TRIM(s.frame_text)
FROM agent_checkpoints c JOIN media_files m ON m.id = c.media_id
JOIN JSON_TABLE(IF(c.checkpoint_key='media:context' AND JSON_VALID(c.payload), c.payload, '{}'),
  '$.segments[*]' COLUMNS(
    seq FOR ORDINALITY, t0 BIGINT PATH '$.startMs', t1 BIGINT PATH '$.endMs',
    NESTED PATH '$.ocrTexts[*]' COLUMNS(line_num FOR ORDINALITY, frame_text LONGTEXT PATH '$')
  )) s ON TRUE
WHERE c.checkpoint_key='media:context' AND s.t0 >= 0 AND s.t1 > s.t0 AND TRIM(s.frame_text) <> '';
