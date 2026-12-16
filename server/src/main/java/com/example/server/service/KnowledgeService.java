package com.example.server.service;

import com.example.server.common.ErrorCode;
import com.example.server.dto.KnowledgePage;
import com.example.server.dto.VideoContext;
import com.example.server.exception.BusinessException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Search materialized speech and frame text within a single user's media library. */
@Service
public class KnowledgeService {
  static final int PAGE_SIZE = 24;
  private final JdbcTemplate db;

  public KnowledgeService(JdbcTemplate db) {
    this.db = db;
  }

  private record Line(int segment, int number, long start, long end, String text) {}

  // Called inside the checkpoint transaction, after the media row and context have been locked.
  @Transactional
  public void replace(long mediaId, VideoContext context) {
    db.update("DELETE FROM knowledge_segments WHERE media_id=?", mediaId);
    var rows = new ArrayList<Line>();
    int segment = 0;
    for (var s : context.segments()) {
      segment++;
      if (!s.transcript().isBlank())
        rows.add(new Line(segment, 0, s.startMs(), s.endMs(), s.transcript().strip()));
      int number = 0;
      for (String text : s.ocrTexts()) {
        number++;
        if (!text.isBlank())
          rows.add(new Line(segment, number, s.startMs(), s.endMs(), text.strip()));
      }
    }
    if (rows.isEmpty()) return;
    db.batchUpdate(
        """
        INSERT INTO knowledge_segments(media_id,segment_no,line_no,start_ms,end_ms,body)
        VALUES(?,?,?,?,?,?)
        """,
        rows,
        100,
        (ps, row) -> {
          ps.setLong(1, mediaId);
          ps.setInt(2, row.segment());
          ps.setInt(3, row.number());
          ps.setLong(4, row.start());
          ps.setLong(5, row.end());
          ps.setString(6, row.text());
        });
  }

  static List<String> terms(String query) {
    if (query == null || query.isBlank() || query.codePointCount(0, query.length()) > 80)
      throw invalid("请输入 1 至 80 个字符");
    var terms =
        Arrays.stream(query.strip().toLowerCase(Locale.ROOT).split("(?U)\\s+"))
            .filter(t -> !t.isBlank())
            .distinct()
            .toList();
    if (terms.isEmpty() || terms.size() > 6) throw invalid("请输入 1 至 6 个关键词，用空格分隔");
    return terms;
  }

  private static BusinessException invalid(String message) {
    return new BusinessException(ErrorCode.INVALID_ARGUMENT, message);
  }

  @Transactional(readOnly = true, timeout = 8)
  public KnowledgePage search(long userId, String query, String source, int offset) {
    var words = terms(query);
    if (offset < 0) throw invalid("偏移量不能为负数");
    String filter =
        switch (source) {
          case "ALL" -> "";
          case "ASR" -> " AND s.line_no=0";
          case "OCR" -> " AND s.line_no>0";
          default -> throw invalid("来源须为 ALL、ASR 或 OCR");
        };
    // Only SQL constants are interpolated. LOCATE treats %, _ and quotes literally.
    String conditions =
        String.join(" AND ", Collections.nCopies(words.size(), "LOCATE(?,s.body)>0"));
    // Prefer an exact phrase, then an earlier occurrence. Deduplicate the sources of a segment.
    // Round-robin by video before pagination, so a long lecture never occupies the entire first
    // page.
    String sql =
        """
        WITH candidates AS (
          SELECT s.media_id,s.segment_no,s.line_no,s.start_ms,
                 LOCATE(?,s.body)>0 AS phrase,LOCATE(?,s.body) AS pos
          FROM media_files m JOIN knowledge_segments s ON s.media_id=m.id
          WHERE m.user_id=? AND m.status='COMPLETED' %s AND %s
        ), chosen AS (
          SELECT c.*,ROW_NUMBER() OVER (
            PARTITION BY media_id,segment_no ORDER BY phrase DESC,pos,line_no
          ) AS line_rank FROM candidates c
        ), ranked AS (
          SELECT c.*,ROW_NUMBER() OVER (
            PARTITION BY media_id ORDER BY phrase DESC,pos,start_ms,segment_no
          ) AS video_rank FROM chosen c WHERE line_rank=1
        ), page_hits AS (
          SELECT r.*,COUNT(*) OVER () AS hit_total,SUM(video_rank=1) OVER () AS video_total
          FROM ranked r ORDER BY video_rank,phrase DESC,pos,media_id DESC,segment_no LIMIT ? OFFSET ?
        )
        SELECT p.*,m.filename,s.end_ms,
               CONCAT(IF(p.pos>61,'…',''),SUBSTRING(s.body,GREATEST(1,p.pos-60),260),
                      IF(CHAR_LENGTH(s.body)>=GREATEST(1,p.pos-60)+260,'…','')) AS excerpt
        FROM page_hits p JOIN media_files m ON m.id=p.media_id
        JOIN knowledge_segments s ON s.media_id=p.media_id AND s.segment_no=p.segment_no AND s.line_no=p.line_no
        ORDER BY p.video_rank,p.phrase DESC,p.pos,p.media_id DESC,p.segment_no
        """
            .formatted(filter, conditions);
    var params = new ArrayList<Object>();
    params.add(String.join(" ", words));
    params.add(words.getFirst());
    params.add(userId);
    params.addAll(words);
    params.add(PAGE_SIZE);
    params.add(offset);
    return db.query(
        sql,
        rs -> {
          long total = 0, count = 0;
          var hits = new ArrayList<KnowledgePage.Hit>();
          while (rs.next()) {
            total = rs.getLong("hit_total");
            count = rs.getLong("video_total");
            hits.add(
                new KnowledgePage.Hit(
                    rs.getLong("media_id"),
                    rs.getString("filename"),
                    rs.getLong("start_ms"),
                    rs.getLong("end_ms"),
                    rs.getInt("line_no") == 0 ? "ASR" : "OCR",
                    rs.getString("excerpt")));
          }
          return new KnowledgePage(total, count, hits);
        },
        params.toArray());
  }
}
