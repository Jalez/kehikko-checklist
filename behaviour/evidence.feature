@UC-CHECKLIST-15
Feature: A line checked against a tracker fact
  A line can name one fact the tracker reads as its evidence. A tick made with it keeps what the fact said, and is
  said to be stale once the item moves on. Nothing ticks itself.

  Scenario: A tick on "pipeline green" goes stale after new commits
    Given the person made the standing checklist "PR standards" for pull requests
    And "PR standards" has the lines "Pipeline green"
    And "Pipeline green" on "PR standards" is checked against the pipeline
    And the tracker reads "gh#300" as a pull request whose pipeline passed at "4f6d7bb1"
    When the person picks "gh#300"
    And the person ticks "Pipeline green" on "PR standards" for "gh#300" with what the tracker says
    And the person picks "gh#300"
    Then the tick on "Pipeline green" for "gh#300" keeps "pipeline: success at 4f6d7bb"
    And the tick on "Pipeline green" for "gh#300" is not stale
    When the tracker reads "gh#300" as a pull request whose pipeline passed at "9a0c3e21"
    Then the tick on "Pipeline green" for "gh#300" is stale
    And "PR standards" for "gh#300" reads "Pipeline green: passed"
