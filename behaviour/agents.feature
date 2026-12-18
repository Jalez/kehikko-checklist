Feature: An agent and the person's standards
  Agents answer lines; only the person decides what a standing checklist says and what it applies to. An agent may
  keep one-off lists of its own, and is told plainly what one is.

  @UC-CHECKLIST-24
  Scenario: A standing checklist is made only when the person asked
    When the agent creates the standing checklist "PR standards" for pull requests
    Then the agent is refused with "Nothing was changed"
    When the agent creates the standing checklist "PR standards" for pull requests because the person asked "make one for PRs"
    Then the agent reads "it is the checklist for pull requests now"

  @UC-CHECKLIST-24
  Scenario: A line on a standing checklist is added only when the person asked
    Given the person made the standing checklist "Issue standards" for issues
    When the agent adds the line "Linked to its epic" to "Issue standards"
    Then the agent is refused with "Change it only when they asked you to"
    When the agent adds the line "Linked to its epic" to "Issue standards" because the person asked "add a line about epics"
    And the agent reads the checklist "Issue standards"
    Then the agent reads "Linked to its epic"

  @UC-CHECKLIST-25
  Scenario: An agent's one-off list, said to be one, and its lines
    When the agent creates the one-off checklist "Release prep"
    Then the agent reads "This is a ONE-OFF list"
    And the agent reads "do not belong on a checklist"
    When the agent adds the line "Changelog" to "Release prep"
    And the agent adds the line "Tag" to "Release prep"
    And the agent rewords "Changelog" on "Release prep" to "Changelog written"
    And the agent moves "Tag" on "Release prep" to position 1
    And the agent reads the checklist "Release prep"
    Then the agent reads "1. [ ] "
    And the lines of "Release prep" are "Tag, Changelog written"
    When the agent moves "Tag" on "Release prep" to the position "up"
    Then the agent is refused with "position"
    When the agent drops "Tag" from "Release prep"
    Then the lines of "Release prep" are "Changelog written"

  @UC-CHECKLIST-26
  Scenario: A project with no checklists says so, and names the starters
    When the agent reads every checklist
    Then the agent reads "There are no checklists in"
    And the agent reads "Pull and merge request standards"
    And the agent reads "Writing standards"
