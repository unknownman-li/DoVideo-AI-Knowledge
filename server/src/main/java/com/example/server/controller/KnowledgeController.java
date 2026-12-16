package com.example.server.controller;

import com.example.server.common.Result;
import com.example.server.dto.KnowledgePage;
import com.example.server.service.AuthService;
import com.example.server.service.KnowledgeService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class KnowledgeController {
  private final KnowledgeService knowledge;

  public KnowledgeController(KnowledgeService knowledge) {
    this.knowledge = knowledge;
  }

  @GetMapping("/analysis/knowledge")
  public Result<KnowledgePage> search(
      @RequestAttribute(AuthService.REQUEST_USER_ID) Long userId,
      @RequestParam String query,
      @RequestParam(defaultValue = "ALL") String source,
      @RequestParam(defaultValue = "0") int offset) {
    return Result.ok(knowledge.search(userId, query, source, offset));
  }
}
