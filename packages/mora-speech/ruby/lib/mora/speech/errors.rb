# frozen_string_literal: true
# SPDX-License-Identifier: MIT

module Mora
  module Speech
    class Error < StandardError; end

    class ConnectionError < Error; end

    class APIError < Error
      attr_reader :status, :code, :body

      def initialize(message, status:, code: nil, body: nil)
        super(message)
        @status = status
        @code = code
        @body = body
      end
    end

    class ValidationError < APIError; end
    class NotFoundError < APIError; end
    class ServiceUnavailableError < APIError; end
  end
end
