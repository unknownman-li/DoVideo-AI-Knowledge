package com.example.server.dto;

import java.util.List;

/** A timestamp always refers to the original segment, not to a word within it. */
public record KnowledgePage(long total, long videoCount, List<Hit> hits) {
  public record Hit(
      long mediaId, String filename, long startMs, long endMs, String source, String snippet) {}
}
