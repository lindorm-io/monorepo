Feature: invalid tag name

  @issue(1234)
  Scenario: a draft outside the root carries an illegal tag name
    Given the covered feature is read
    Then the feature ran
