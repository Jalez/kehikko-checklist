@UC-CHECKLIST-35
Feature: Another module's page answers a ref's standing checklist
  A module that shows one change reads the standing checklist for it here and sends back what the person pressed.
  Only a module's server that proves who it is may send an answer, and the record says where it was pressed.

  Scenario: The person answers in another module, and it is theirs
    Given the person made the standing checklist "MR standards" for merge requests
    And "MR standards" has the lines "Reviewed"
    And the module "kehikot.references" is running on this computer
    When "kehikot.references" reads the standing checklist for the merge request "!44"
    Then it is told "!44" uses "MR standards" with "Reviewed" unanswered
    When "kehikot.references" sends the person's answer passed to "Reviewed" for the merge request "!44"
    Then it is told "Reviewed" is passed by the person
    When the agent answers "Reviewed" on "MR standards" as failed for "!44" with the note "no"
    Then the agent is refused with "only a person can change or take back"

  Scenario: An answer from something that cannot prove which module it is changes nothing
    Given the person made the standing checklist "MR standards" for merge requests
    And "MR standards" has the lines "Reviewed"
    When something sends an answer passed to "Reviewed" for the merge request "!44" with a pass nobody minted
    Then it is refused with "did not prove which module it is"
