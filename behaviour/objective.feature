Feature: Keep the selected checklist satisfied

  @UC-CHECKLIST-39
  Scenario: Offer a choice before maintenance, then control the space without sending authority
    Given the tracker reads "gh#300" as a pull request
    When the person picks "gh#300"
    Then maintenance offers a checklist choice instead of starting
    Given the person made the standing checklist "Review" for pull requests
    When the person picks "gh#300"
    Then maintenance offers start and only shows the picked change's status with pause, resume and stop

  @UC-CHECKLIST-40
  Scenario: The host sees the project choice unless the kehikko has its own
    Given the person made the standing checklist "Review" for pull requests
    And "Review" has the lines "Consider accessibility"
    And the person made the standing checklist "Extra" for pull requests
    And "Extra" has the lines "Check wording"
    And the tracker reads "gh#300" as a pull request
    When the person picks "gh#300"
    Then the host reads Review by default and Extra only with its override
    And the evaluation refuses browser calls, other projects and closed changes

  @UC-CHECKLIST-40
  Scenario: A person's evidence belongs to the source and target they checked
    Given the person made the standing checklist "Review" for pull requests
    And "Review" has the lines "Pipeline green"
    And "Pipeline green" on "Review" is checked against the pipeline
    And the tracker identifies both revisions and the passing run
    When the person picks "gh#300"
    And the person ticks "Pipeline green" on "Review" for "gh#300" with what the tracker says
    Then maintenance distinguishes current, missing, stale and canceled evidence
    When the person picks "gh#300"
    Then "Review" for "gh#300" reads "Pipeline green: passed"
