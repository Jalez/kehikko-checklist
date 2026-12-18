Feature: One standing checklist per kind of item
  A standing checklist is the person's expectations for every item of a kind. Each kind uses the one the person
  chose, and every item of that kind is read against it. Nothing here ships a list and nothing is chosen by itself.

  @UC-CHECKLIST-1 @UC-CHECKLIST-8
  Scenario: A standing checklist made for issues is in front of every issue
    Given the person made the standing checklist "Issue standards" for issues
    And "Issue standards" has the lines "Reproduced, Root cause named"
    And the tracker reads "gh#105" as an issue
    When the person picks "gh#105"
    Then the page shows "Issue standards" for "gh#105"
    And "Issue standards" for "gh#105" reads "Reproduced: unchecked, Root cause named: unchecked"
    And the page says "gh#105" uses "Issue standards"

  @UC-CHECKLIST-2
  Scenario: A starter adopted with one press is that kind's checklist, once
    Given the tracker reads "gh#12" as an issue
    When the person adopts the starter "Issue standards"
    And the person picks "gh#12"
    Then the page says "gh#12" uses "Issue standards"
    When the person adopts the starter "Issue standards"
    Then the person is told "already"

  @UC-CHECKLIST-3
  Scenario: The person chooses which checklist a kind uses, and every item of it follows
    Given the person made the standing checklist "Quick issue check" for issues
    And the person made the standing checklist "Thorough issue check" for issues
    And the tracker reads "gh#5" as an issue
    When the person chooses "Thorough issue check" for issues
    And the person picks "gh#5"
    Then the page shows "Thorough issue check" for "gh#5"
    And the page does not show "Quick issue check" for "gh#5"

  @UC-CHECKLIST-3 @UC-CHECKLIST-4
  Scenario: A kind with no checklist chosen shows no standard, and an agent is given none
    Given the person made the standing checklist "Issue standards" for issues
    And the tracker reads "gh#5" as an issue
    When the person chooses no checklist for issues
    And the person picks "gh#5"
    Then the page shows no checklist
    And the page says no checklist is chosen for "gh#5"
    When the agent reads the checklists for the issue "gh#5"
    Then the agent reads "No checklist is chosen for issues"

  @UC-CHECKLIST-5
  Scenario: A list said to apply to pull requests is in front of a pull request opened later
    Given the person made the one-off checklist "Review notes"
    And "Review notes" has the lines "Read the diff"
    When the person says "Review notes" applies to pull requests
    And the tracker reads "gh#77" as a pull request
    And the person picks "gh#77"
    Then the page shows "Review notes" for "gh#77"
