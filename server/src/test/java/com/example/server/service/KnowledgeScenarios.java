package com.example.server.service;

import static org.junit.jupiter.api.Assertions.*;

import com.example.server.dto.VideoContext;
import com.example.server.dto.VideoContext.VideoSegment;
import java.util.List;
import java.util.stream.IntStream;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** Runs in the existing MySQL integration suite, always on an isolated disposable database. */
final class KnowledgeScenarios {
  static void exercise(JdbcTemplate db) {
    var k = new KnowledgeService(db);
    var tx = new TransactionTemplate(new DataSourceTransactionManager(db.getDataSource()));
    for (long id : List.of(81L, 82L, 83L)) {
      db.update(
          "INSERT INTO media_files (id,user_id,filename,status,file_path)"
              + " VALUES(?,?,?,'COMPLETED','fixture')",
          id,
          id == 83 ? 9 : 8,
          id + ".mp4");
    }
    var context =
        new VideoContext(
            "test",
            "",
            IntStream.range(0, 27)
                .mapToObj(
                    i ->
                        new VideoSegment(
                            i * 1000L,
                            i * 1000L + 1000,
                            "Java 调用栈",
                            List.of("JAVA 调用栈", "JAVA 调用栈", "100%_"),
                            List.of()))
                .toList());
    var second =
        new VideoContext(
            "test", "", List.of(new VideoSegment(3000, 6000, "第二节 JAVA 虚拟机栈", null, null)));
    k.replace(81, context);
    k.replace(81, context);
    k.replace(82, second);
    k.replace(83, context);
    var page = k.search(8, "java 栈", "ALL", 0);
    assertEquals(28, page.total());
    assertEquals(2, page.videoCount());
    assertEquals(24, page.hits().size());
    assertNotEquals(page.hits().get(0).mediaId(), page.hits().get(1).mediaId());
    assertTrue(page.hits().stream().noneMatch(h -> h.mediaId() == 83));
    var rest = k.search(8, "java 栈", "ALL", 24);
    assertEquals(4, rest.hits().size());
    assertTrue(rest.hits().stream().noneMatch(page.hits()::contains));
    assertEquals(27, k.search(8, "JAVA", "OCR", 0).total());
    assertEquals(0, k.search(8, "%_", "ASR", 0).total());
    assertEquals(27, k.search(8, "%_", "ALL", 0).total());
    assertEquals(0, k.search(8, "' OR 1=1", "ALL", 0).total());
    assertEquals(0, k.search(10, "Java", "ALL", 0).total());
    tx.executeWithoutResult(
        t -> {
          k.replace(81, second);
          t.setRollbackOnly();
        });
    assertEquals(27, k.search(8, "调用栈", "ALL", 0).total());
    k.replace(81, second);
    assertEquals(0, k.search(8, "调用栈", "ALL", 0).total());
    db.update("DELETE FROM media_files WHERE id=82");
    assertEquals(1, k.search(8, "java", "ALL", 0).total());
    assertEquals(
        0,
        db.queryForObject(
            "SELECT COUNT(*) FROM knowledge_segments WHERE media_id=82", Integer.class));
    db.update("DELETE FROM media_files WHERE id IN(81,83)");
  }
}
