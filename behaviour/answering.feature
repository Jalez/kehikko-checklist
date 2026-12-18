Feature: Answering a line
  For one item a line is passed, failed, not applicable, working or blocked, or unchecked. The person answers on the
  page; an agent answers at the door, under its own name. What the person answered is theirs.

  Background:
    Given the person made the standing checklist "Issue standards" for issues
    And "Issue standards" has the lines "Reproduced, Root cause named, Docs updated, Release noted, Owner told"
    And the tracker reads "gh#105" as an issue

  @UC-CHECKLIST-20
  Scenario: The person answers each line, and takes one back
    When the person ticks "Reproduced" on "Issue standards" for "gh#105"
    And the person marks "Root cause named" on "Issue standards" as failed for "gh#105"
    And the person marks "Docs updated" on "Issue standards" as na for "gh#105"
    And the person marks "Release noted" on "Issue standards" as working for "gh#105"
    And the person marks "Owner told" on "Issue standards" as blocked for "gh#105"
    And the person picks "gh#105"
    Then "Issue standards" for "gh#105" reads "Reproduced: passed, Root cause named: failed, Docs updated: na, Release noted: working, Owner told: blocked"
    When the person takes back their answer to "Reproduced" on "Issue standards" for "gh#105"
    And the person picks "gh#105"
    Then "Issue standards" for "gh#105" reads "Reproduced: unchecked, Root cause named: failed, Docs updated: na, Release noted: working, Owner told: blocked"

  @UC-CHECKLIST-21
  Scenario: An agent answers with a note, under its own name, and takes it back
    When the agent answers "Reproduced" on "Issue standards" as failed for "gh#105" with the note "still crashes on 2.3"
    Then the agent reads "is marked failed for ref:gh#105, by Claude"
    And the agent reads "(Claude, over MCP: still crashes on 2.3)"
    When the person picks "gh#105"
    Then "Issue standards" for "gh#105" reads "Reproduced: failed, Root cause named: unchecked, Docs updated: unchecked, Release noted: unchecked, Owner told: unchecked"
    When the agent takes back its answer to "Reproduced" on "Issue standards" for "gh#105"
    And the person picks "gh#105"
    Then "Issue standards" for "gh#105" reads "Reproduced: unchecked, Root cause named: unchecked, Docs updated: unchecked, Release noted: unchecked, Owner told: unchecked"

  @UC-CHECKLIST-22
  Scenario: What the person ticked an agent cannot change, take back or drop
    Given the person ticks "Reproduced" on "Issue standards" for "gh#105"
    When the agent answers "Reproduced" on "Issue standards" as failed for "gh#105" with the note "I disagree"
    Then the agent is refused with "only a person can change or take back"
    When the agent takes back its answer to "Reproduced" on "Issue standards" for "gh#105"
    Then the agent is refused with "only a person can change or take back"
    When the agent drops "Reproduced" from "Issue standards" because the person asked "drop it"
    Then the agent is refused with "only a person can change or take back"
    When the person picks "gh#105"
    Then "Issue standards" for "gh#105" reads "Reproduced: passed, Root cause named: unchecked, Docs updated: unchecked, Release noted: unchecked, Owner told: unchecked"

  @UC-CHECKLIST-23
  Scenario: An agent reads what is answered for an item, and one list in full
    Given the agent answers "Reproduced" on "Issue standards" as passed for "gh#105" with the note "steps in the issue"
    When the agent reads the checklists for the issue "gh#105"
    Then the agent reads "Issue standards"
    And the agent reads "passed 1 · failed 0 · n/a 0 · unchecked 4"
    And the agent reads "[x]"
    When the agent reads the checklist "Issue standards"
    Then the agent reads "Root cause named"
