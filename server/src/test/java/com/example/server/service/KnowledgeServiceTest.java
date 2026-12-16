package com.example.server.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.example.server.dto.VideoContext;
import com.example.server.exception.BusinessException;
import com.example.server.repository.AgentCheckpointRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

class KnowledgeServiceTest {
  @Test
  void splitsUnicodeSpacesAndNormalizesTerms() {
    assertEquals(List.of("java", "虚拟机"), KnowledgeService.terms("  Java　虚拟机 Java  "));
  }

  @Test
  void boundsQueryAndFiltersBeforeAccessingStorage() {
    var db = mock(JdbcTemplate.class);
    var service = new KnowledgeService(db);
    for (String bad : List.of("　", "x".repeat(81), "1 2 3 4 5 6 7"))
      assertThrows(BusinessException.class, () -> service.search(3, bad, "ALL", 0));
    assertThrows(BusinessException.class, () -> service.search(1, "a", "other", 0));
    assertThrows(BusinessException.class, () -> service.search(1, "a", "ALL", -1));
    verifyNoInteractions(db);
  }

  @Test
  void indexesContextOnlyAfterSuccessfulWrite() {
    var store = mock(AgentCheckpointRepository.class);
    var knowledge = mock(KnowledgeService.class);
    var cp = new AgentCheckpointService(null, new ObjectMapper(), store, knowledge);
    var context = new VideoContext("test", "private goal", List.of());
    doThrow(new IllegalStateException())
        .when(store)
        .write(anyLong(), anyString(), anyString(), anyString(), anyString(), any(), any());
    assertThrows(IllegalStateException.class, () -> cp.saveContext(10L, context));
    verifyNoInteractions(knowledge);
  }
}
