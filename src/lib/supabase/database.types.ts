
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "audit_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"changes": NonNullable<Json>,"created_at": string,"entity": string,"entity_id": string,"id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"changes"?: NonNullable<Json>,"created_at"?: string,"entity": string,"entity_id": string,"id"?: never
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"changes"?: NonNullable<Json>,"created_at"?: string,"entity"?: string,"entity_id"?: string,"id"?: never
                  }
                  Relationships: [
                    
                  ]
                },"categories": {
                  Row: {
                    "created_at": string,"gender": Database["public"]['Enums']["category_gender"],"id": string,"is_active": boolean,"name": string,"short_name": string,"slug": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"gender": Database["public"]['Enums']["category_gender"],"id"?: string,"is_active"?: boolean,"name": string,"short_name": string,"slug": string,"sort_order"?: number
                  }
                  Update: {
                    "created_at"?: string,"gender"?: Database["public"]['Enums']["category_gender"],"id"?: string,"is_active"?: boolean,"name"?: string,"short_name"?: string,"slug"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    
                  ]
                },"clubs": {
                  Row: {
                    "address": string | null,"city": string,"created_at": string,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"city": string,"created_at"?: string,"id"?: string,"name": string
                  }
                  Update: {
                    "address"?: string | null,"city"?: string,"created_at"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"courts": {
                  Row: {
                    "club_id": string,"id": string,"is_active": boolean,"name": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "club_id": string,"id"?: string,"is_active"?: boolean,"name": string,"sort_order"?: number
                  }
                  Update: {
                    "club_id"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "courts_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    }
                  ]
                },"draw_entries": {
                  Row: {
                    "draw_id": string,"position": number,"registration_id": string,"seed_number": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "draw_id": string,"position": number,"registration_id": string,"seed_number"?: number | null
                  }
                  Update: {
                    "draw_id"?: string,"position"?: number,"registration_id"?: string,"seed_number"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "draw_entries_draw_id_fkey"
      columns: ["draw_id"]
isOneToOne: false
      referencedRelation: "draws"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "draw_entries_registration_id_fkey"
      columns: ["registration_id"]
isOneToOne: false
      referencedRelation: "registrations"
      referencedColumns: ["id"]
    }
                  ]
                },"draws": {
                  Row: {
                    "created_at": string,"id": string,"published_at": string | null,"random_seed": string,"rules_snapshot": NonNullable<Json>,"status": Database["public"]['Enums']["draw_status"],"tournament_category_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"published_at"?: string | null,"random_seed": string,"rules_snapshot": NonNullable<Json>,"status"?: Database["public"]['Enums']["draw_status"],"tournament_category_id": string,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"published_at"?: string | null,"random_seed"?: string,"rules_snapshot"?: NonNullable<Json>,"status"?: Database["public"]['Enums']["draw_status"],"tournament_category_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "draws_tournament_category_id_fkey"
      columns: ["tournament_category_id"]
isOneToOne: false
      referencedRelation: "tournament_categories"
      referencedColumns: ["id"]
    }
                  ]
                },"email_messages": {
                  Row: {
                    "attempts": number,"created_at": string,"expires_at": string,"id": string,"kind": Database["public"]['Enums']["email_kind"],"last_error": string | null,"match_at": string | null,"match_court_id": string | null,"match_id": string | null,"next_attempt_at": string,"payload": NonNullable<Json>,"player_id": string,"registration_id": string | null,"sent_at": string | null,"seq": number,"status": Database["public"]['Enums']["email_status"],"tournament_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"created_at"?: string,"expires_at": string,"id"?: string,"kind": Database["public"]['Enums']["email_kind"],"last_error"?: string | null,"match_at"?: string | null,"match_court_id"?: string | null,"match_id"?: string | null,"next_attempt_at"?: string,"payload": NonNullable<Json>,"player_id": string,"registration_id"?: string | null,"sent_at"?: string | null,"seq"?: never,"status"?: Database["public"]['Enums']["email_status"],"tournament_id": string
                  }
                  Update: {
                    "attempts"?: number,"created_at"?: string,"expires_at"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["email_kind"],"last_error"?: string | null,"match_at"?: string | null,"match_court_id"?: string | null,"match_id"?: string | null,"next_attempt_at"?: string,"payload"?: NonNullable<Json>,"player_id"?: string,"registration_id"?: string | null,"sent_at"?: string | null,"seq"?: never,"status"?: Database["public"]['Enums']["email_status"],"tournament_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "email_messages_match_court_id_fkey"
      columns: ["match_court_id"]
isOneToOne: false
      referencedRelation: "courts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "email_messages_match_id_fkey"
      columns: ["match_id"]
isOneToOne: false
      referencedRelation: "matches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "email_messages_player_id_fkey"
      columns: ["player_id"]
isOneToOne: false
      referencedRelation: "players"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "email_messages_registration_id_fkey"
      columns: ["registration_id"]
isOneToOne: false
      referencedRelation: "registrations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "email_messages_tournament_id_fkey"
      columns: ["tournament_id"]
isOneToOne: false
      referencedRelation: "tournaments"
      referencedColumns: ["id"]
    }
                  ]
                },"images": {
                  Row: {
                    "content": string,"created_at": string,"height": number,"id": string,"width": number
                  }
                  ComputedFields: never
                  Insert: {
                    "content": string,"created_at"?: string,"height": number,"id"?: string,"width": number
                  }
                  Update: {
                    "content"?: string,"created_at"?: string,"height"?: number,"id"?: string,"width"?: number
                  }
                  Relationships: [
                    
                  ]
                },"match_sets": {
                  Row: {
                    "games_a": number,"games_b": number,"match_id": string,"set_number": number,"tiebreak_a": number | null,"tiebreak_b": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "games_a": number,"games_b": number,"match_id": string,"set_number": number,"tiebreak_a"?: number | null,"tiebreak_b"?: number | null
                  }
                  Update: {
                    "games_a"?: number,"games_b"?: number,"match_id"?: string,"set_number"?: number,"tiebreak_a"?: number | null,"tiebreak_b"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "match_sets_match_id_fkey"
      columns: ["match_id"]
isOneToOne: false
      referencedRelation: "matches"
      referencedColumns: ["id"]
    }
                  ]
                },"matches": {
                  Row: {
                    "bracket": Database["public"]['Enums']["bracket_kind"],"court_id": string | null,"draw_id": string,"id": string,"loser_continues": boolean,"loser_to_match_id": string | null,"loser_to_slot": number | null,"outcome": Database["public"]['Enums']["match_outcome"] | null,"position": number,"registration_a_id": string | null,"registration_b_id": string | null,"round": number,"scheduled_at": string | null,"status": Database["public"]['Enums']["match_status"],"updated_at": string,"version": number,"winner_id": string | null,"winner_to_match_id": string | null,"winner_to_slot": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "bracket": Database["public"]['Enums']["bracket_kind"],"court_id"?: string | null,"draw_id": string,"id"?: string,"loser_continues"?: boolean,"loser_to_match_id"?: string | null,"loser_to_slot"?: number | null,"outcome"?: Database["public"]['Enums']["match_outcome"] | null,"position": number,"registration_a_id"?: string | null,"registration_b_id"?: string | null,"round": number,"scheduled_at"?: string | null,"status"?: Database["public"]['Enums']["match_status"],"updated_at"?: string,"version"?: number,"winner_id"?: string | null,"winner_to_match_id"?: string | null,"winner_to_slot"?: number | null
                  }
                  Update: {
                    "bracket"?: Database["public"]['Enums']["bracket_kind"],"court_id"?: string | null,"draw_id"?: string,"id"?: string,"loser_continues"?: boolean,"loser_to_match_id"?: string | null,"loser_to_slot"?: number | null,"outcome"?: Database["public"]['Enums']["match_outcome"] | null,"position"?: number,"registration_a_id"?: string | null,"registration_b_id"?: string | null,"round"?: number,"scheduled_at"?: string | null,"status"?: Database["public"]['Enums']["match_status"],"updated_at"?: string,"version"?: number,"winner_id"?: string | null,"winner_to_match_id"?: string | null,"winner_to_slot"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "matches_court_id_fkey"
      columns: ["court_id"]
isOneToOne: false
      referencedRelation: "courts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "matches_draw_id_fkey"
      columns: ["draw_id"]
isOneToOne: false
      referencedRelation: "draws"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "matches_draw_id_registration_a_id_fkey"
      columns: ["draw_id","registration_a_id"]
isOneToOne: false
      referencedRelation: "draw_entries"
      referencedColumns: ["draw_id","registration_id"]
    },{
      foreignKeyName: "matches_draw_id_registration_b_id_fkey"
      columns: ["draw_id","registration_b_id"]
isOneToOne: false
      referencedRelation: "draw_entries"
      referencedColumns: ["draw_id","registration_id"]
    },{
      foreignKeyName: "matches_loser_to_match_id_draw_id_fkey"
      columns: ["loser_to_match_id","draw_id"]
isOneToOne: false
      referencedRelation: "matches"
      referencedColumns: ["id","draw_id"]
    },{
      foreignKeyName: "matches_winner_to_match_id_draw_id_fkey"
      columns: ["winner_to_match_id","draw_id"]
isOneToOne: false
      referencedRelation: "matches"
      referencedColumns: ["id","draw_id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount_cents": number,"created_at": string,"currency": string,"id": string,"method": Database["public"]['Enums']["payment_method"],"notes": string | null,"paid_at": string | null,"recorded_by": string | null,"refunded_cents": number,"registration_id": string,"status": Database["public"]['Enums']["payment_status"],"stripe_checkout_session_id": string | null,"stripe_payment_intent_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents": number,"created_at"?: string,"currency"?: string,"id"?: string,"method": Database["public"]['Enums']["payment_method"],"notes"?: string | null,"paid_at"?: string | null,"recorded_by"?: string | null,"refunded_cents"?: number,"registration_id": string,"status"?: Database["public"]['Enums']["payment_status"],"stripe_checkout_session_id"?: string | null,"stripe_payment_intent_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "amount_cents"?: number,"created_at"?: string,"currency"?: string,"id"?: string,"method"?: Database["public"]['Enums']["payment_method"],"notes"?: string | null,"paid_at"?: string | null,"recorded_by"?: string | null,"refunded_cents"?: number,"registration_id"?: string,"status"?: Database["public"]['Enums']["payment_status"],"stripe_checkout_session_id"?: string | null,"stripe_payment_intent_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_registration_id_fkey"
      columns: ["registration_id"]
isOneToOne: false
      referencedRelation: "registrations"
      referencedColumns: ["id"]
    }
                  ]
                },"player_private": {
                  Row: {
                    "birth_date": string,"created_at": string,"email": string,"first_name": string,"last_name": string,"phone": string,"player_id": string,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "birth_date": string,"created_at"?: string,"email": string,"first_name": string,"last_name": string,"phone": string,"player_id": string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "birth_date"?: string,"created_at"?: string,"email"?: string,"first_name"?: string,"last_name"?: string,"phone"?: string,"player_id"?: string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "player_private_player_id_fkey"
      columns: ["player_id"]
isOneToOne: true
      referencedRelation: "players"
      referencedColumns: ["id"]
    }
                  ]
                },"players": {
                  Row: {
                    "created_at": string,"display_name": string,"id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"display_name": string,"id"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"display_name"?: string,"id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"registration_consents": {
                  Row: {
                    "accepted_at": string,"accepted_in_person": boolean,"document_version": string,"id": string,"kind": Database["public"]['Enums']["consent_kind"],"player_id": string,"registration_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string,"accepted_in_person": boolean,"document_version": string,"id"?: string,"kind": Database["public"]['Enums']["consent_kind"],"player_id": string,"registration_id": string
                  }
                  Update: {
                    "accepted_at"?: string,"accepted_in_person"?: boolean,"document_version"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["consent_kind"],"player_id"?: string,"registration_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "registration_consents_player_id_fkey"
      columns: ["player_id"]
isOneToOne: false
      referencedRelation: "players"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "registration_consents_registration_id_fkey"
      columns: ["registration_id"]
isOneToOne: false
      referencedRelation: "registrations"
      referencedColumns: ["id"]
    }
                  ]
                },"registration_players": {
                  Row: {
                    "created_at": string,"id": string,"is_live": boolean,"played_match_ids": (string)[],"player_id": string,"registration_id": string,"replaced_at": string | null,"slot": number,"tournament_category_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_live"?: boolean,"played_match_ids"?: (string)[],"player_id": string,"registration_id": string,"replaced_at"?: string | null,"slot": number,"tournament_category_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_live"?: boolean,"played_match_ids"?: (string)[],"player_id"?: string,"registration_id"?: string,"replaced_at"?: string | null,"slot"?: number,"tournament_category_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "registration_players_player_id_fkey"
      columns: ["player_id"]
isOneToOne: false
      referencedRelation: "players"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "registration_players_registration_id_tournament_category_i_fkey"
      columns: ["registration_id","tournament_category_id"]
isOneToOne: false
      referencedRelation: "registrations"
      referencedColumns: ["id","tournament_category_id"]
    }
                  ]
                },"registration_submissions": {
                  Row: {
                    "created_at": string,"needs_review": boolean,"registration_id": string,"slot": number,"submitted": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"needs_review"?: boolean,"registration_id": string,"slot": number,"submitted": NonNullable<Json>
                  }
                  Update: {
                    "created_at"?: string,"needs_review"?: boolean,"registration_id"?: string,"slot"?: number,"submitted"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "registration_submissions_registration_id_fkey"
      columns: ["registration_id"]
isOneToOne: false
      referencedRelation: "registrations"
      referencedColumns: ["id"]
    }
                  ]
                },"registrations": {
                  Row: {
                    "access_token": string,"close_reason": string | null,"closed_at": string | null,"confirmed_at": string | null,"created_at": string,"hold_expires_at": string | null,"id": string,"idempotency_key": string,"notes": string | null,"price_cents": number,"reference": string,"source": Database["public"]['Enums']["registration_source"],"status": Database["public"]['Enums']["registration_status"],"tournament_category_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "access_token"?: string,"close_reason"?: string | null,"closed_at"?: string | null,"confirmed_at"?: string | null,"created_at"?: string,"hold_expires_at"?: string | null,"id"?: string,"idempotency_key"?: string,"notes"?: string | null,"price_cents": number,"reference"?: string,"source"?: Database["public"]['Enums']["registration_source"],"status"?: Database["public"]['Enums']["registration_status"],"tournament_category_id": string,"updated_at"?: string
                  }
                  Update: {
                    "access_token"?: string,"close_reason"?: string | null,"closed_at"?: string | null,"confirmed_at"?: string | null,"created_at"?: string,"hold_expires_at"?: string | null,"id"?: string,"idempotency_key"?: string,"notes"?: string | null,"price_cents"?: number,"reference"?: string,"source"?: Database["public"]['Enums']["registration_source"],"status"?: Database["public"]['Enums']["registration_status"],"tournament_category_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "registrations_tournament_category_id_fkey"
      columns: ["tournament_category_id"]
isOneToOne: false
      referencedRelation: "tournament_categories"
      referencedColumns: ["id"]
    }
                  ]
                },"sponsors": {
                  Row: {
                    "created_at": string,"id": string,"logo_id": string | null,"name": string,"website_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"logo_id"?: string | null,"name": string,"website_url"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"logo_id"?: string | null,"name"?: string,"website_url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "sponsors_logo_id_fkey"
      columns: ["logo_id"]
isOneToOne: true
      referencedRelation: "images"
      referencedColumns: ["id"]
    }
                  ]
                },"staff_members": {
                  Row: {
                    "created_at": string,"role": Database["public"]['Enums']["staff_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"role"?: Database["public"]['Enums']["staff_role"],"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"role"?: Database["public"]['Enums']["staff_role"],"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"stripe_events": {
                  Row: {
                    "id": string,"last_error": string | null,"processed_at": string | null,"received_at": string,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id": string,"last_error"?: string | null,"processed_at"?: string | null,"received_at"?: string,"type": string
                  }
                  Update: {
                    "id"?: string,"last_error"?: string | null,"processed_at"?: string | null,"received_at"?: string,"type"?: string
                  }
                  Relationships: [
                    
                  ]
                },"tournament_categories": {
                  Row: {
                    "capacity": number,"category_id": string,"created_at": string,"id": string,"is_open": boolean,"price_cents": number,"rules": NonNullable<Json>,"tournament_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "capacity": number,"category_id": string,"created_at"?: string,"id"?: string,"is_open"?: boolean,"price_cents": number,"rules"?: NonNullable<Json>,"tournament_id": string
                  }
                  Update: {
                    "capacity"?: number,"category_id"?: string,"created_at"?: string,"id"?: string,"is_open"?: boolean,"price_cents"?: number,"rules"?: NonNullable<Json>,"tournament_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tournament_categories_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tournament_categories_tournament_id_fkey"
      columns: ["tournament_id"]
isOneToOne: false
      referencedRelation: "tournaments"
      referencedColumns: ["id"]
    }
                  ]
                },"tournament_prizes": {
                  Row: {
                    "bracket": Database["public"]['Enums']["bracket_kind"] | null,"description": string | null,"id": string,"sort_order": number,"title": string,"tournament_category_id": string | null,"tournament_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bracket"?: Database["public"]['Enums']["bracket_kind"] | null,"description"?: string | null,"id"?: string,"sort_order"?: number,"title": string,"tournament_category_id"?: string | null,"tournament_id": string
                  }
                  Update: {
                    "bracket"?: Database["public"]['Enums']["bracket_kind"] | null,"description"?: string | null,"id"?: string,"sort_order"?: number,"title"?: string,"tournament_category_id"?: string | null,"tournament_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tournament_prizes_tournament_category_id_tournament_id_fkey"
      columns: ["tournament_category_id","tournament_id"]
isOneToOne: false
      referencedRelation: "tournament_categories"
      referencedColumns: ["id","tournament_id"]
    },{
      foreignKeyName: "tournament_prizes_tournament_id_fkey"
      columns: ["tournament_id"]
isOneToOne: false
      referencedRelation: "tournaments"
      referencedColumns: ["id"]
    }
                  ]
                },"tournament_sponsors": {
                  Row: {
                    "sort_order": number,"sponsor_id": string,"tournament_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "sort_order"?: number,"sponsor_id": string,"tournament_id": string
                  }
                  Update: {
                    "sort_order"?: number,"sponsor_id"?: string,"tournament_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tournament_sponsors_sponsor_id_fkey"
      columns: ["sponsor_id"]
isOneToOne: false
      referencedRelation: "sponsors"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tournament_sponsors_tournament_id_fkey"
      columns: ["tournament_id"]
isOneToOne: false
      referencedRelation: "tournaments"
      referencedColumns: ["id"]
    }
                  ]
                },"tournaments": {
                  Row: {
                    "club_id": string | null,"created_at": string,"description": string | null,"draws_public": boolean,"ends_on": string,"hold_minutes": number,"id": string,"name": string,"pairs_public": boolean,"poster_id": string | null,"registration_closes_at": string | null,"registration_opens_at": string | null,"regulations": string | null,"rules": NonNullable<Json>,"schedule_version": number,"slug": string,"starts_on": string,"status": Database["public"]['Enums']["tournament_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "club_id"?: string | null,"created_at"?: string,"description"?: string | null,"draws_public"?: boolean,"ends_on": string,"hold_minutes"?: number,"id"?: string,"name": string,"pairs_public"?: boolean,"poster_id"?: string | null,"registration_closes_at"?: string | null,"registration_opens_at"?: string | null,"regulations"?: string | null,"rules"?: NonNullable<Json>,"schedule_version"?: number,"slug": string,"starts_on": string,"status"?: Database["public"]['Enums']["tournament_status"],"updated_at"?: string
                  }
                  Update: {
                    "club_id"?: string | null,"created_at"?: string,"description"?: string | null,"draws_public"?: boolean,"ends_on"?: string,"hold_minutes"?: number,"id"?: string,"name"?: string,"pairs_public"?: boolean,"poster_id"?: string | null,"registration_closes_at"?: string | null,"registration_opens_at"?: string | null,"regulations"?: string | null,"rules"?: NonNullable<Json>,"schedule_version"?: number,"slug"?: string,"starts_on"?: string,"status"?: Database["public"]['Enums']["tournament_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tournaments_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tournaments_poster_id_fkey"
      columns: ["poster_id"]
isOneToOne: true
      referencedRelation: "images"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "allow_request":
{ Args: { "p_action": string,"p_client_key": string,"p_max_per_day": number,"p_max_per_hour": number }; Returns: boolean
                           },
"cancel_registration":
{ Args: { "p_registration_id": string }; Returns: undefined
                           },
"claim_email":
{ Args: Record<PropertyKey, never>; Returns: {
              "email": string,"first_name": string,"id": string,"kind": Database["public"]['Enums']["email_kind"],"payload": Json
            }[]
                           },
"create_pair_registration":
{ Args: { "p_consents": Json,"p_expected_price_cents": number,"p_idempotency_key": string,"p_max_categories": number,"p_notes"?: string,"p_players": Json,"p_tournament_category_id": string }; Returns: string
                           },
"delete_draft_tournament":
{ Args: { "p_tournament_id": string }; Returns: undefined
                           },
"discard_draft_draw":
{ Args: { "p_actor_id": string,"p_draw_id": string }; Returns: undefined
                           },
"duplicate_tournament":
{ Args: { "p_closes_at"?: string,"p_ends_on": string,"p_name": string,"p_opens_at"?: string,"p_slug": string,"p_source_id": string,"p_starts_on": string }; Returns: string
                           },
"finish_email":
{ Args: { "p_error"?: string,"p_id": string,"p_result": string }; Returns: undefined
                           },
"pair_players":
{ Args: { "p_tournament_id": string }; Returns: {
              "player_id": string,"registration_id": string,"slot": number
            }[]
                           },
"player_entries":
{ Args: { "p_player_id": string }; Returns: {
              "category_name": string,"category_slug": string,"ends_on": string,"entry_key": string,"excluded_match_ids": (string)[],"only_match_ids": (string)[],"partner_id": string,"partner_name": string,"player_name": string,"registration_id": string,"starts_on": string,"tournament_id": string,"tournament_name": string,"tournament_slug": string,"tournament_status": Database["public"]['Enums']["tournament_status"]
            }[]
                           },
"publish_draw":
{ Args: { "p_actor_id": string,"p_draw_id": string }; Returns: undefined
                           },
"read_image":
{ Args: { "p_id": string }; Returns: string
                           },
"record_registration_payment":
{ Args: { "p_registration_id": string }; Returns: undefined
                           },
"resolve_player_review":
{ Args: { "p_registration_id": string,"p_slot": number }; Returns: undefined
                           },
"retry_emails":
{ Args: { "p_tournament_id": string }; Returns: undefined
                           },
"save_club_courts":
{ Args: { "p_club_id": string,"p_courts": Json }; Returns: undefined
                           },
"save_draft_draw":
{ Args: { "p_action": string,"p_actor_id": string,"p_entries": Json,"p_matches": Json,"p_random_seed": string,"p_rules": Json,"p_tournament_category_id": string }; Returns: string
                           },
"save_match_result":
{ Args: { "p_actor_id": string,"p_draw_id": string,"p_expected_version": number,"p_match_id": string,"p_matches": Json }; Returns: undefined
                           },
"save_match_schedule":
{ Args: { "p_actor_id": string,"p_changes": Json,"p_expected_version": number,"p_tournament_id": string }; Returns: undefined
                           },
"save_sponsor":
{ Args: { "p_id"?: string,"p_logo"?: Json,"p_name": string,"p_remove_logo"?: boolean,"p_website_url"?: string }; Returns: undefined
                           },
"save_tournament_categories":
{ Args: { "p_categories": Json,"p_tournament_id": string }; Returns: undefined
                           },
"save_tournament_prizes":
{ Args: { "p_prizes": Json,"p_tournament_id": string }; Returns: undefined
                           },
"save_tournament_sponsors":
{ Args: { "p_sponsor_ids": (string)[],"p_tournament_id": string }; Returns: undefined
                           },
"set_tournament_poster":
{ Args: { "p_image"?: Json,"p_tournament_id": string }; Returns: undefined
                           },
"substitute_player":
{ Args: { "p_consents": Json,"p_max_categories": number,"p_out_player_id": string,"p_player": Json,"p_registration_id": string }; Returns: undefined
                           },
"tournament_availability":
{ Args: { "p_tournament_id": string }; Returns: {
              "available": number,"capacity": number,"confirmed": number,"held": number,"tournament_category_id": string
            }[]
                           },
"undo_registration_payment":
{ Args: { "p_registration_id": string }; Returns: undefined
                           },
"update_player":
{ Args: { "p_birth_date": string,"p_display_name": string,"p_email": string,"p_first_name": string,"p_last_name": string,"p_phone": string,"p_player_id": string }; Returns: undefined
                           },
"visible_pairs":
{ Args: { "p_tournament_id": string }; Returns: {
              "player_one": string,"player_two": string,"registration_id": string,"tournament_category_id": string
            }[]
                           }
          }
          Enums: {
            "bracket_kind": "main"|"consolation","category_gender": "male"|"female"|"mixed","consent_kind": "regulations"|"privacy","draw_status": "draft"|"published"|"superseded","email_kind": "registration_confirmed"|"registration_cancelled"|"draw_published"|"match_scheduled"|"match_changed"|"match_unscheduled"|"match_removed"|"tournament_cancelled"|"tournament_reactivated"|"tournament_changed"|"player_added"|"player_removed"|"partner_changed","email_status": "pending"|"sending"|"sent"|"failed"|"skipped","match_outcome": "played"|"retirement"|"walkover"|"bye","match_status": "pending"|"scheduled"|"in_progress"|"finished"|"postponed"|"cancelled","payment_method": "stripe"|"manual","payment_status": "pending"|"succeeded"|"failed"|"expired"|"partially_refunded"|"refunded","registration_source": "online"|"manual","registration_status": "pending_payment"|"confirmed"|"cancelled"|"refunded","staff_role": "admin","tournament_status": "draft"|"published"|"in_progress"|"finished"|"archived"|"cancelled"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "bracket_kind": ["main", "consolation"],"category_gender": ["male", "female", "mixed"],"consent_kind": ["regulations", "privacy"],"draw_status": ["draft", "published", "superseded"],"email_kind": ["registration_confirmed", "registration_cancelled", "draw_published", "match_scheduled", "match_changed", "match_unscheduled", "match_removed", "tournament_cancelled", "tournament_reactivated", "tournament_changed", "player_added", "player_removed", "partner_changed"],"email_status": ["pending", "sending", "sent", "failed", "skipped"],"match_outcome": ["played", "retirement", "walkover", "bye"],"match_status": ["pending", "scheduled", "in_progress", "finished", "postponed", "cancelled"],"payment_method": ["stripe", "manual"],"payment_status": ["pending", "succeeded", "failed", "expired", "partially_refunded", "refunded"],"registration_source": ["online", "manual"],"registration_status": ["pending_payment", "confirmed", "cancelled", "refunded"],"staff_role": ["admin"],"tournament_status": ["draft", "published", "in_progress", "finished", "archived", "cancelled"]
          }
        }
} as const
