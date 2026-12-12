export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      activity_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          entity_id: string | null
          entity_type: string | null
          id: number
          metadata: NonNullable<Json>
          store_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: never
          metadata?: NonNullable<Json>
          store_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: never
          metadata?: NonNullable<Json>
          store_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "activity_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_logs_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      claims: {
        Row: {
          category: string
          created_at: string
          description: string
          id: string
          job_id: string | null
          order_id: string | null
          reference: string
          reporter_name: string | null
          reporter_phone: string | null
          reporter_type: string
          reporter_user_id: string | null
          resolution: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: Database["public"]["Enums"]["claim_status"]
          store_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          description: string
          id?: string
          job_id?: string | null
          order_id?: string | null
          reference?: string
          reporter_name?: string | null
          reporter_phone?: string | null
          reporter_type: string
          reporter_user_id?: string | null
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: Database["public"]["Enums"]["claim_status"]
          store_id?: string | null
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string
          id?: string
          job_id?: string | null
          order_id?: string | null
          reference?: string
          reporter_name?: string | null
          reporter_phone?: string | null
          reporter_type?: string
          reporter_user_id?: string | null
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: Database["public"]["Enums"]["claim_status"]
          store_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "claims_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "delivery_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claims_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claims_reporter_user_id_fkey"
            columns: ["reporter_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claims_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claims_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      courier_locations: {
        Row: {
          accuracy: number | null
          courier_id: string
          heading: number | null
          id: number
          job_id: string | null
          lat: number
          lng: number
          received_at: string
          recorded_at: string
          speed: number | null
        }
        ComputedFields: never
        Insert: {
          accuracy?: number | null
          courier_id: string
          heading?: number | null
          id?: never
          job_id?: string | null
          lat: number
          lng: number
          received_at?: string
          recorded_at: string
          speed?: number | null
        }
        Update: {
          accuracy?: number | null
          courier_id?: string
          heading?: number | null
          id?: never
          job_id?: string | null
          lat?: number
          lng?: number
          received_at?: string
          recorded_at?: string
          speed?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "courier_locations_courier_id_fkey"
            columns: ["courier_id"]
            isOneToOne: false
            referencedRelation: "couriers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "courier_locations_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "delivery_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      courier_store_memberships: {
        Row: {
          courier_id: string
          created_at: string
          status: Database["public"]["Enums"]["membership_status"]
          store_id: string
        }
        ComputedFields: never
        Insert: {
          courier_id: string
          created_at?: string
          status?: Database["public"]["Enums"]["membership_status"]
          store_id: string
        }
        Update: {
          courier_id?: string
          created_at?: string
          status?: Database["public"]["Enums"]["membership_status"]
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "courier_store_memberships_courier_id_fkey"
            columns: ["courier_id"]
            isOneToOne: false
            referencedRelation: "couriers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "courier_store_memberships_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      couriers: {
        Row: {
          account_status: Database["public"]["Enums"]["courier_account_status"]
          availability: Database["public"]["Enums"]["courier_availability"]
          availability_changed_at: string | null
          created_at: string
          created_by: string | null
          full_name: string
          id: string
          id_document_path: string | null
          kind: Database["public"]["Enums"]["courier_kind"]
          last_accuracy: number | null
          last_heading: number | null
          last_lat: number | null
          last_lng: number | null
          last_location_at: string | null
          last_seen_at: string | null
          last_speed: number | null
          notes: string | null
          phone: string
          review_note: string | null
          updated_at: string
          user_id: string | null
          vehicle_plate: string | null
          vehicle_type: string | null
          zone: string | null
          zone_lat: number | null
          zone_lng: number | null
          zone_radius_km: number | null
        }
        ComputedFields: never
        Insert: {
          account_status?: Database["public"]["Enums"]["courier_account_status"]
          availability?: Database["public"]["Enums"]["courier_availability"]
          availability_changed_at?: string | null
          created_at?: string
          created_by?: string | null
          full_name: string
          id?: string
          id_document_path?: string | null
          kind: Database["public"]["Enums"]["courier_kind"]
          last_accuracy?: number | null
          last_heading?: number | null
          last_lat?: number | null
          last_lng?: number | null
          last_location_at?: string | null
          last_seen_at?: string | null
          last_speed?: number | null
          notes?: string | null
          phone: string
          review_note?: string | null
          updated_at?: string
          user_id?: string | null
          vehicle_plate?: string | null
          vehicle_type?: string | null
          zone?: string | null
          zone_lat?: number | null
          zone_lng?: number | null
          zone_radius_km?: number | null
        }
        Update: {
          account_status?: Database["public"]["Enums"]["courier_account_status"]
          availability?: Database["public"]["Enums"]["courier_availability"]
          availability_changed_at?: string | null
          created_at?: string
          created_by?: string | null
          full_name?: string
          id?: string
          id_document_path?: string | null
          kind?: Database["public"]["Enums"]["courier_kind"]
          last_accuracy?: number | null
          last_heading?: number | null
          last_lat?: number | null
          last_lng?: number | null
          last_location_at?: string | null
          last_seen_at?: string | null
          last_speed?: number | null
          notes?: string | null
          phone?: string
          review_note?: string | null
          updated_at?: string
          user_id?: string | null
          vehicle_plate?: string | null
          vehicle_type?: string | null
          zone?: string | null
          zone_lat?: number | null
          zone_lng?: number | null
          zone_radius_km?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "couriers_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "couriers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          address: string | null
          created_at: string
          email: string | null
          full_name: string
          id: string
          lat: number | null
          lng: number | null
          notes: string | null
          phone: string
          store_id: string
          updated_at: string
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string
          email?: string | null
          full_name: string
          id?: string
          lat?: number | null
          lng?: number | null
          notes?: string | null
          phone: string
          store_id: string
          updated_at?: string
          whatsapp?: string | null
        }
        Update: {
          address?: string | null
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          lat?: number | null
          lng?: number | null
          notes?: string | null
          phone?: string
          store_id?: string
          updated_at?: string
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customers_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_assignments: {
        Row: {
          courier_id: string
          id: string
          job_id: string
          note: string | null
          offered_at: string
          offered_by: string | null
          responded_at: string | null
          status: Database["public"]["Enums"]["assignment_status"]
        }
        ComputedFields: never
        Insert: {
          courier_id: string
          id?: string
          job_id: string
          note?: string | null
          offered_at?: string
          offered_by?: string | null
          responded_at?: string | null
          status?: Database["public"]["Enums"]["assignment_status"]
        }
        Update: {
          courier_id?: string
          id?: string
          job_id?: string
          note?: string | null
          offered_at?: string
          offered_by?: string | null
          responded_at?: string | null
          status?: Database["public"]["Enums"]["assignment_status"]
        }
        Relationships: [
          {
            foreignKeyName: "delivery_assignments_courier_id_fkey"
            columns: ["courier_id"]
            isOneToOne: false
            referencedRelation: "couriers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_assignments_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "delivery_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_assignments_offered_by_fkey"
            columns: ["offered_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_events: {
        Row: {
          actor_id: string | null
          created_at: string
          id: number
          job_id: string
          lat: number | null
          lng: number | null
          message: string | null
          status: Database["public"]["Enums"]["job_status"] | null
          type: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          id?: never
          job_id: string
          lat?: number | null
          lng?: number | null
          message?: string | null
          status?: Database["public"]["Enums"]["job_status"] | null
          type: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          id?: never
          job_id?: string
          lat?: number | null
          lng?: number | null
          message?: string | null
          status?: Database["public"]["Enums"]["job_status"] | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "delivery_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_events_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "delivery_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_jobs: {
        Row: {
          accepted_at: string | null
          cancel_reason: string | null
          cancelled_at: string | null
          cash_collected: boolean
          collect_amount: number
          courier_id: string | null
          created_at: string
          created_by: string | null
          currency: string
          delivered_at: string | null
          distance_km: number | null
          dropoff_address: string
          dropoff_lat: number | null
          dropoff_lng: number | null
          dropoff_name: string
          dropoff_phone: string
          failed_at: string | null
          failure_reason: string | null
          id: string
          in_transit_at: string | null
          instructions: string | null
          offered_at: string | null
          order_id: string | null
          package_description: string | null
          package_type: string | null
          payer: string
          payment_method: Database["public"]["Enums"]["payment_method"]
          payment_status: Database["public"]["Enums"]["payment_status"]
          picked_up_at: string | null
          pickup_address: string
          pickup_lat: number | null
          pickup_lng: number | null
          pickup_name: string | null
          pickup_phone: string | null
          price: number
          proof_note: string | null
          proof_photo_path: string | null
          proof_recipient_name: string | null
          recipient_confirmed_at: string | null
          reference: string
          requester_name: string | null
          requester_phone: string | null
          requester_user_id: string | null
          share_courier_phone: boolean
          source: Database["public"]["Enums"]["job_source"]
          status: Database["public"]["Enums"]["job_status"]
          store_id: string | null
          tracking_active: boolean
          tracking_token: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          cash_collected?: boolean
          collect_amount?: number
          courier_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          delivered_at?: string | null
          distance_km?: number | null
          dropoff_address: string
          dropoff_lat?: number | null
          dropoff_lng?: number | null
          dropoff_name: string
          dropoff_phone: string
          failed_at?: string | null
          failure_reason?: string | null
          id?: string
          in_transit_at?: string | null
          instructions?: string | null
          offered_at?: string | null
          order_id?: string | null
          package_description?: string | null
          package_type?: string | null
          payer?: string
          payment_method?: Database["public"]["Enums"]["payment_method"]
          payment_status?: Database["public"]["Enums"]["payment_status"]
          picked_up_at?: string | null
          pickup_address: string
          pickup_lat?: number | null
          pickup_lng?: number | null
          pickup_name?: string | null
          pickup_phone?: string | null
          price?: number
          proof_note?: string | null
          proof_photo_path?: string | null
          proof_recipient_name?: string | null
          recipient_confirmed_at?: string | null
          reference?: string
          requester_name?: string | null
          requester_phone?: string | null
          requester_user_id?: string | null
          share_courier_phone?: boolean
          source: Database["public"]["Enums"]["job_source"]
          status?: Database["public"]["Enums"]["job_status"]
          store_id?: string | null
          tracking_active?: boolean
          tracking_token?: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          cash_collected?: boolean
          collect_amount?: number
          courier_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          delivered_at?: string | null
          distance_km?: number | null
          dropoff_address?: string
          dropoff_lat?: number | null
          dropoff_lng?: number | null
          dropoff_name?: string
          dropoff_phone?: string
          failed_at?: string | null
          failure_reason?: string | null
          id?: string
          in_transit_at?: string | null
          instructions?: string | null
          offered_at?: string | null
          order_id?: string | null
          package_description?: string | null
          package_type?: string | null
          payer?: string
          payment_method?: Database["public"]["Enums"]["payment_method"]
          payment_status?: Database["public"]["Enums"]["payment_status"]
          picked_up_at?: string | null
          pickup_address?: string
          pickup_lat?: number | null
          pickup_lng?: number | null
          pickup_name?: string | null
          pickup_phone?: string | null
          price?: number
          proof_note?: string | null
          proof_photo_path?: string | null
          proof_recipient_name?: string | null
          recipient_confirmed_at?: string | null
          reference?: string
          requester_name?: string | null
          requester_phone?: string | null
          requester_user_id?: string | null
          share_courier_phone?: boolean
          source?: Database["public"]["Enums"]["job_source"]
          status?: Database["public"]["Enums"]["job_status"]
          store_id?: string | null
          tracking_active?: boolean
          tracking_token?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "delivery_jobs_courier_id_fkey"
            columns: ["courier_id"]
            isOneToOne: false
            referencedRelation: "couriers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_jobs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_jobs_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_jobs_requester_user_id_fkey"
            columns: ["requester_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_jobs_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      invitations: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          courier_id: string | null
          created_at: string
          created_by: string | null
          expires_at: string
          id: string
          kind: Database["public"]["Enums"]["invitation_kind"]
          label: string | null
          permissions: string[]
          revoked_at: string | null
          store_id: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          courier_id?: string | null
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          kind: Database["public"]["Enums"]["invitation_kind"]
          label?: string | null
          permissions?: string[]
          revoked_at?: string | null
          store_id: string
          token_hash: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          courier_id?: string | null
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["invitation_kind"]
          label?: string | null
          permissions?: string[]
          revoked_at?: string | null
          store_id?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "invitations_accepted_by_fkey"
            columns: ["accepted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitations_courier_id_fkey"
            columns: ["courier_id"]
            isOneToOne: false
            referencedRelation: "couriers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitations_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      order_events: {
        Row: {
          actor_id: string | null
          created_at: string
          from_status: Database["public"]["Enums"]["order_status"] | null
          id: number
          message: string | null
          order_id: string
          store_id: string
          to_status: Database["public"]["Enums"]["order_status"] | null
          type: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          from_status?: Database["public"]["Enums"]["order_status"] | null
          id?: never
          message?: string | null
          order_id: string
          store_id: string
          to_status?: Database["public"]["Enums"]["order_status"] | null
          type: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          from_status?: Database["public"]["Enums"]["order_status"] | null
          id?: never
          message?: string | null
          order_id?: string
          store_id?: string
          to_status?: Database["public"]["Enums"]["order_status"] | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_events_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          created_at: string
          id: string
          line_total: number | null
          name: string
          order_id: string
          product_id: string | null
          quantity: number
          unit_price: number
          variant_id: string | null
          variant_name: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          line_total?: never
          name: string
          order_id: string
          product_id?: string | null
          quantity: number
          unit_price: number
          variant_id?: string | null
          variant_name?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          line_total?: never
          name?: string
          order_id?: string
          product_id?: string | null
          quantity?: number
          unit_price?: number
          variant_id?: string | null
          variant_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          cancelled_at: string | null
          confirmed_at: string | null
          created_at: string
          created_by: string | null
          currency: string
          current_job_id: string | null
          customer_id: string | null
          customer_name: string
          customer_phone: string
          delivered_at: string | null
          delivery_address: string | null
          delivery_fee: number
          delivery_lat: number | null
          delivery_lng: number | null
          delivery_mode: string
          deposit_amount: number
          discount: number
          id: string
          instructions: string | null
          internal_note: string | null
          number: number
          payment_due_at: string | null
          payment_method: Database["public"]["Enums"]["payment_method"]
          payment_plan: string
          payment_status: Database["public"]["Enums"]["payment_status"]
          reference: string
          source: Database["public"]["Enums"]["order_source"]
          status: Database["public"]["Enums"]["order_status"]
          store_id: string
          subtotal: number
          total: number
          tracking_token: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cancelled_at?: string | null
          confirmed_at?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          current_job_id?: string | null
          customer_id?: string | null
          customer_name: string
          customer_phone: string
          delivered_at?: string | null
          delivery_address?: string | null
          delivery_fee?: number
          delivery_lat?: number | null
          delivery_lng?: number | null
          delivery_mode?: string
          deposit_amount?: number
          discount?: number
          id?: string
          instructions?: string | null
          internal_note?: string | null
          number: number
          payment_due_at?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"]
          payment_plan?: string
          payment_status?: Database["public"]["Enums"]["payment_status"]
          reference: string
          source?: Database["public"]["Enums"]["order_source"]
          status?: Database["public"]["Enums"]["order_status"]
          store_id: string
          subtotal?: number
          total?: number
          tracking_token?: string
          updated_at?: string
        }
        Update: {
          cancelled_at?: string | null
          confirmed_at?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          current_job_id?: string | null
          customer_id?: string | null
          customer_name?: string
          customer_phone?: string
          delivered_at?: string | null
          delivery_address?: string | null
          delivery_fee?: number
          delivery_lat?: number | null
          delivery_lng?: number | null
          delivery_mode?: string
          deposit_amount?: number
          discount?: number
          id?: string
          instructions?: string | null
          internal_note?: string | null
          number?: number
          payment_due_at?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"]
          payment_plan?: string
          payment_status?: Database["public"]["Enums"]["payment_status"]
          reference?: string
          source?: Database["public"]["Enums"]["order_source"]
          status?: Database["public"]["Enums"]["order_status"]
          store_id?: string
          subtotal?: number
          total?: number
          tracking_token?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_current_job_fk"
            columns: ["current_job_id"]
            isOneToOne: false
            referencedRelation: "delivery_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string
          id: string
          name: string
          owner_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          owner_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          owner_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organizations_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      plans: {
        Row: {
          code: string
          currency: string
          is_public: boolean
          max_couriers: number
          max_staff: number
          price_monthly: number
          sort_order: number
          tracking: Database["public"]["Enums"]["tracking_level"]
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          code: string
          currency?: string
          is_public?: boolean
          max_couriers?: number
          max_staff?: number
          price_monthly?: number
          sort_order?: number
          tracking?: Database["public"]["Enums"]["tracking_level"]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          code?: string
          currency?: string
          is_public?: boolean
          max_couriers?: number
          max_staff?: number
          price_monthly?: number
          sort_order?: number
          tracking?: Database["public"]["Enums"]["tracking_level"]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "plans_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_settings: {
        Row: {
          description: string | null
          key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          key: string
          updated_at?: string
          updated_by?: string | null
          value: NonNullable<Json>
        }
        Update: {
          description?: string | null
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "platform_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      product_categories: {
        Row: {
          created_at: string
          id: string
          name: string
          position: number
          store_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          position?: number
          store_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          position?: number
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_categories_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          category_id: string | null
          created_at: string
          description: string | null
          id: string
          images: string[]
          name: string
          preorder_eta: string | null
          price: number
          promo_price: number | null
          sale_mode: string
          share_code: string
          sku: string | null
          status: Database["public"]["Enums"]["product_status"]
          stock: number | null
          store_id: string
          track_stock: boolean
          updated_at: string
          variants: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          images?: string[]
          name: string
          preorder_eta?: string | null
          price: number
          promo_price?: number | null
          sale_mode?: string
          share_code?: string
          sku?: string | null
          status?: Database["public"]["Enums"]["product_status"]
          stock?: number | null
          store_id: string
          track_stock?: boolean
          updated_at?: string
          variants?: NonNullable<Json>
        }
        Update: {
          category_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          images?: string[]
          name?: string
          preorder_eta?: string | null
          price?: number
          promo_price?: number | null
          sale_mode?: string
          share_code?: string
          sku?: string | null
          status?: Database["public"]["Enums"]["product_status"]
          stock?: number | null
          store_id?: string
          track_stock?: boolean
          updated_at?: string
          variants?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "product_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string | null
          full_name: string
          id: string
          is_platform_admin: boolean
          is_suspended: boolean
          phone: string | null
          suspended_reason: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string
          id: string
          is_platform_admin?: boolean
          is_suspended?: boolean
          phone?: string | null
          suspended_reason?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          is_platform_admin?: boolean
          is_suspended?: boolean
          phone?: string | null
          suspended_reason?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      server_secrets: {
        Row: {
          created_at: string
          name: string
          secret_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          name: string
          secret_hash: string
        }
        Update: {
          created_at?: string
          name?: string
          secret_hash?: string
        }
        Relationships: []
      }
      store_members: {
        Row: {
          created_at: string
          permissions: string[]
          role: Database["public"]["Enums"]["store_role"]
          store_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          permissions?: string[]
          role?: Database["public"]["Enums"]["store_role"]
          store_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          permissions?: string[]
          role?: Database["public"]["Enums"]["store_role"]
          store_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_members_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      store_subscriptions: {
        Row: {
          external_reference: string | null
          paid_at: string | null
          provider: string
          provider_fee: number
          admin_note: string | null
          amount: number
          created_at: string
          currency: string
          ends_at: string | null
          id: string
          months: number
          note: string | null
          payer_phone: string | null
          payment_method: Database["public"]["Enums"]["payment_method"] | null
          payment_reference: string | null
          plan_code: string
          reference: string
          requested_by: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          starts_at: string | null
          status: Database["public"]["Enums"]["subscription_status"]
          store_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          external_reference?: string | null
          paid_at?: string | null
          provider?: string
          provider_fee?: number
          admin_note?: string | null
          amount?: number
          created_at?: string
          currency?: string
          ends_at?: string | null
          id?: string
          months: number
          note?: string | null
          payer_phone?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          payment_reference?: string | null
          plan_code: string
          reference?: string
          requested_by?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          starts_at?: string | null
          status?: Database["public"]["Enums"]["subscription_status"]
          store_id: string
          updated_at?: string
        }
        Update: {
          external_reference?: string | null
          paid_at?: string | null
          provider?: string
          provider_fee?: number
          admin_note?: string | null
          amount?: number
          created_at?: string
          currency?: string
          ends_at?: string | null
          id?: string
          months?: number
          note?: string | null
          payer_phone?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          payment_reference?: string | null
          plan_code?: string
          reference?: string
          requested_by?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          starts_at?: string | null
          status?: Database["public"]["Enums"]["subscription_status"]
          store_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_subscriptions_plan_code_fkey"
            columns: ["plan_code"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "store_subscriptions_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_subscriptions_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_subscriptions_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      order_escrows: {
        Row: {
          admin_decision: string | null
          admin_note: string | null
          buyer_confirmed_at: string | null
          commission_amount: number
          commission_percent: number
          created_at: string
          currency: string
          decided_at: string | null
          decided_by: string | null
          delivered_at: string | null
          held_amount: number
          id: string
          order_id: string
          payout_amount: number
          provider_fees: number
          refund_reason: string | null
          refund_requested_at: string | null
          refunded_at: string | null
          release_after: string | null
          released_at: string | null
          status: string
          store_id: string
          updated_at: string
          vendor_note: string | null
          vendor_responded_at: string | null
          vendor_response: string | null
        }
        ComputedFields: never
        Insert: {
          admin_decision?: string | null
          admin_note?: string | null
          buyer_confirmed_at?: string | null
          commission_amount?: number
          commission_percent?: number
          created_at?: string
          currency: string
          decided_at?: string | null
          decided_by?: string | null
          delivered_at?: string | null
          held_amount?: number
          id?: string
          order_id: string
          payout_amount?: number
          provider_fees?: number
          refund_reason?: string | null
          refund_requested_at?: string | null
          refunded_at?: string | null
          release_after?: string | null
          released_at?: string | null
          status?: string
          store_id: string
          updated_at?: string
          vendor_note?: string | null
          vendor_responded_at?: string | null
          vendor_response?: string | null
        }
        Update: {
          admin_decision?: string | null
          admin_note?: string | null
          buyer_confirmed_at?: string | null
          commission_amount?: number
          commission_percent?: number
          created_at?: string
          currency?: string
          decided_at?: string | null
          decided_by?: string | null
          delivered_at?: string | null
          held_amount?: number
          id?: string
          order_id?: string
          payout_amount?: number
          provider_fees?: number
          refund_reason?: string | null
          refund_requested_at?: string | null
          refunded_at?: string | null
          release_after?: string | null
          released_at?: string | null
          status?: string
          store_id?: string
          updated_at?: string
          vendor_note?: string | null
          vendor_responded_at?: string | null
          vendor_response?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_escrows_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_escrows_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      payouts: {
        Row: {
          amount: number
          attempts: number
          claimed_at: string | null
          completed_at: string | null
          created_at: string
          currency: string
          escrow_id: string | null
          id: string
          kind: string
          last_error: string | null
          next_attempt_at: string
          order_id: string | null
          provider_fee: number
          provider_reference: string | null
          provider_trx_id: string | null
          receiver: string | null
          receiver_name: string | null
          reference: string
          service: string | null
          status: string
          store_id: string | null
          transaction_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          attempts?: number
          claimed_at?: string | null
          completed_at?: string | null
          created_at?: string
          currency: string
          escrow_id?: string | null
          id?: string
          kind: string
          last_error?: string | null
          next_attempt_at?: string
          order_id?: string | null
          provider_fee?: number
          provider_reference?: string | null
          provider_trx_id?: string | null
          receiver?: string | null
          receiver_name?: string | null
          reference: string
          service?: string | null
          status?: string
          store_id?: string | null
          transaction_id?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          attempts?: number
          claimed_at?: string | null
          completed_at?: string | null
          created_at?: string
          currency?: string
          escrow_id?: string | null
          id?: string
          kind?: string
          last_error?: string | null
          next_attempt_at?: string
          order_id?: string | null
          provider_fee?: number
          provider_reference?: string | null
          provider_trx_id?: string | null
          receiver?: string | null
          receiver_name?: string | null
          reference?: string
          service?: string | null
          status?: string
          store_id?: string | null
          transaction_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payouts_escrow_id_fkey"
            columns: ["escrow_id"]
            isOneToOne: false
            referencedRelation: "order_escrows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payouts_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payouts_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payouts_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      store_payout_accounts: {
        Row: {
          holder_name: string
          phone: string
          service: string
          store_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          holder_name: string
          phone: string
          service: string
          store_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          holder_name?: string
          phone?: string
          service?: string
          store_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "store_payout_accounts_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      stores: {
        Row: {
          accepted_payment_methods: Database["public"]["Enums"]["payment_method"][]
          address: string | null
          banner_path: string | null
          category: string | null
          city: string | null
          courier_max_active_jobs: number
          created_at: string
          currency: string
          default_delivery_fee: number
          delivery_terms: string | null
          deposit_percent: number | null
          description: string | null
          email: string | null
          id: string
          is_published: boolean
          online_payments_allowed: boolean
          lat: number | null
          lng: number | null
          logo_path: string | null
          name: string
          opening_hours: NonNullable<Json>
          order_seq: number
          organization_id: string
          payment_window_minutes: number
          phone: string | null
          preorder_requires_payment: boolean
          share_courier_phone: boolean
          slug: string
          status: Database["public"]["Enums"]["store_status"]
          status_reason: string | null
          updated_at: string
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_payment_methods?: Database["public"]["Enums"]["payment_method"][]
          address?: string | null
          banner_path?: string | null
          category?: string | null
          city?: string | null
          courier_max_active_jobs?: number
          created_at?: string
          currency?: string
          default_delivery_fee?: number
          delivery_terms?: string | null
          deposit_percent?: number | null
          description?: string | null
          email?: string | null
          id?: string
          is_published?: boolean
          online_payments_allowed?: boolean
          lat?: number | null
          lng?: number | null
          logo_path?: string | null
          name: string
          opening_hours?: NonNullable<Json>
          order_seq?: number
          organization_id: string
          payment_window_minutes?: number
          phone?: string | null
          preorder_requires_payment?: boolean
          share_courier_phone?: boolean
          slug: string
          status?: Database["public"]["Enums"]["store_status"]
          status_reason?: string | null
          updated_at?: string
          whatsapp?: string | null
        }
        Update: {
          accepted_payment_methods?: Database["public"]["Enums"]["payment_method"][]
          address?: string | null
          banner_path?: string | null
          category?: string | null
          city?: string | null
          courier_max_active_jobs?: number
          created_at?: string
          currency?: string
          default_delivery_fee?: number
          delivery_terms?: string | null
          deposit_percent?: number | null
          description?: string | null
          email?: string | null
          id?: string
          is_published?: boolean
          online_payments_allowed?: boolean
          lat?: number | null
          lng?: number | null
          logo_path?: string | null
          name?: string
          opening_hours?: NonNullable<Json>
          order_seq?: number
          organization_id?: string
          payment_window_minutes?: number
          phone?: string | null
          preorder_requires_payment?: boolean
          share_courier_phone?: boolean
          slug?: string
          status?: Database["public"]["Enums"]["store_status"]
          status_reason?: string | null
          updated_at?: string
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stores_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      transactions: {
        Row: {
          provider_fee: number
          amount: number
          confirmed_at: string | null
          confirmed_by: string | null
          created_at: string
          currency: string
          external_reference: string | null
          id: string
          job_id: string | null
          kind: string | null
          method: Database["public"]["Enums"]["payment_method"]
          notes: string | null
          order_id: string | null
          payer_phone: string | null
          provider: string
          provider_reference: string | null
          recorded_by: string | null
          status: Database["public"]["Enums"]["transaction_status"]
          store_id: string | null
        }
        ComputedFields: never
        Insert: {
          provider_fee?: number
          amount: number
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          currency?: string
          external_reference?: string | null
          id?: string
          job_id?: string | null
          kind?: string | null
          method: Database["public"]["Enums"]["payment_method"]
          notes?: string | null
          order_id?: string | null
          payer_phone?: string | null
          provider?: string
          provider_reference?: string | null
          recorded_by?: string | null
          status?: Database["public"]["Enums"]["transaction_status"]
          store_id?: string | null
        }
        Update: {
          provider_fee?: number
          amount?: number
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          currency?: string
          external_reference?: string | null
          id?: string
          job_id?: string | null
          kind?: string | null
          method?: Database["public"]["Enums"]["payment_method"]
          notes?: string | null
          order_id?: string | null
          payer_phone?: string | null
          provider?: string
          provider_reference?: string | null
          recorded_by?: string | null
          status?: Database["public"]["Enums"]["transaction_status"]
          store_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "transactions_confirmed_by_fkey"
            columns: ["confirmed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "delivery_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _apply_order_items: {
        Args: {
          p_allow_custom: boolean
          p_items: Json
          p_order: string
          p_store: string
        }
        Returns: undefined
      }
      _find_online_payment: {
        Args: { p_any_reference: string }
        Returns: {
          amount: number
          confirmed_at: string | null
          confirmed_by: string | null
          created_at: string
          currency: string
          external_reference: string | null
          id: string
          job_id: string | null
          kind: string | null
          method: Database["public"]["Enums"]["payment_method"]
          notes: string | null
          order_id: string | null
          payer_phone: string | null
          provider: string
          provider_reference: string | null
          recorded_by: string | null
          status: Database["public"]["Enums"]["transaction_status"]
          store_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "transactions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      _hash_token: { Args: { p_token: string }; Returns: string }
      _refresh_payment_status: {
        Args: { p_job: string; p_order: string }
        Returns: undefined
      }
      _require_payments_secret: {
        Args: { p_secret: string }
        Returns: undefined
      }
      _restock_order_items: { Args: { p_order: string }; Returns: undefined }
      _server_secret_ok: {
        Args: { p_name: string; p_secret: string }
        Returns: boolean
      }
      _upsert_customer: {
        Args: {
          p_address: string
          p_lat: number
          p_lng: number
          p_name: string
          p_phone: string
          p_store: string
        }
        Returns: string
      }
      accept_invitation: { Args: { p_token: string }; Returns: Json }
      add_order_note: {
        Args: { p_note: string; p_order_id: string }
        Returns: undefined
      }
      admin_courier_board: {
        Args: Record<PropertyKey, never>
        Returns: {
          account_status: Database["public"]["Enums"]["courier_account_status"]
          active_jobs: number
          availability: Database["public"]["Enums"]["courier_availability"]
          courier_id: string
          created_at: string
          delivered_total: number
          effective_status: string
          full_name: string
          last_seen_at: string
          linked: boolean
          phone: string
          store_names: string
          vehicle_type: string
          zone: string
        }[]
      }
      admin_daily_series: {
        Args: { p_from: string; p_to: string; p_tz?: string }
        Returns: {
          bucket_day: string
          delivered_count: number
          failed_count: number
          new_stores: number
          orders_count: number
        }[]
      }
      admin_end_subscription: {
        Args: { p_note?: string; p_subscription_id: string }
        Returns: undefined
      }
      admin_grant_subscription: {
        Args: {
          p_months: number
          p_note?: string
          p_plan_code: string
          p_store_id: string
        }
        Returns: string
      }
      admin_overview_stats: {
        Args: { p_from: string; p_to: string }
        Returns: Json
      }
      admin_review_subscription: {
        Args: { p_approve: boolean; p_note?: string; p_subscription_id: string }
        Returns: undefined
      }
      admin_set_courier_suspension: {
        Args: { p_courier_id: string; p_note?: string; p_suspended: boolean }
        Returns: undefined
      }
      admin_set_platform_admin: {
        Args: { p_user_id: string; p_value: boolean }
        Returns: undefined
      }
      admin_set_store_status: {
        Args: {
          p_reason?: string
          p_status: Database["public"]["Enums"]["store_status"]
          p_store_id: string
        }
        Returns: undefined
      }
      admin_set_user_suspension: {
        Args: { p_reason?: string; p_suspended: boolean; p_user_id: string }
        Returns: undefined
      }
      admin_update_plan: {
        Args: { p_code: string; p_payload: Json }
        Returns: undefined
      }
      get_legal_info: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_set_store_online_payments: {
        Args: { p_allowed: boolean; p_store_id: string }
        Returns: undefined
      }
      admin_register_payments_secret: {
        Args: { p_hash: string }
        Returns: undefined
      }
      admin_update_setting: {
        Args: { p_key: string; p_value: Json }
        Returns: undefined
      }
      assign_courier: {
        Args: { p_courier_id: string; p_job_id: string }
        Returns: undefined
      }
      billing_payment_details: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      broadcast_tracking: { Args: { p_token: string }; Returns: undefined }
      cancel_delivery_job: {
        Args: { p_job_id: string; p_reason: string }
        Returns: undefined
      }
      cancel_subscription_request: {
        Args: { p_subscription_id: string }
        Returns: undefined
      }
      confirm_delivery_receipt: { Args: { p_token: string }; Returns: boolean }
      confirm_online_payment: {
        Args: {
          p_amount?: number
          p_provider_reference?: string
          p_reference: string
          p_succeeded: boolean
        }
        Returns: Json
      }
      confirm_transaction: {
        Args: {
          p_status: Database["public"]["Enums"]["transaction_status"]
          p_tx_id: string
        }
        Returns: undefined
      }
      courier_active_jobs: { Args: { p_courier: string }; Returns: number }
      courier_effective_status: {
        Args: {
          p_account: Database["public"]["Enums"]["courier_account_status"]
          p_active_jobs: number
          p_availability: Database["public"]["Enums"]["courier_availability"]
          p_last_seen: string
          p_max_jobs: number
        }
        Returns: string
      }
      courier_heartbeat: { Args: Record<PropertyKey, never>; Returns: Json }
      courier_report_issue: {
        Args: { p_category: string; p_description: string; p_job_id: string }
        Returns: string
      }
      courier_respond_offer: {
        Args: { p_accept: boolean; p_job_id: string; p_reason?: string }
        Returns: undefined
      }
      courier_set_availability: {
        Args: { p_available: boolean }
        Returns: Json
      }
      courier_settings: { Args: Record<PropertyKey, never>; Returns: Json }
      courier_update_job: {
        Args: {
          p_job_id: string
          p_payload?: Json
          p_status: Database["public"]["Enums"]["job_status"]
        }
        Returns: undefined
      }
      courier_update_profile: { Args: { p_payload: Json }; Returns: undefined }
      create_delivery_job: {
        Args: { p_options?: Json; p_order_id: string }
        Returns: Json
      }
      create_online_payment: {
        Args: {
          p_method: Database["public"]["Enums"]["payment_method"]
          p_payer_phone?: string
          p_provider: string
          p_tracking_token: string
        }
        Returns: Json
      }
      create_order: {
        Args: { p_payload: Json; p_store_id: string }
        Returns: Json
      }
      create_staff_invitation: {
        Args: { p_label?: string; p_permissions: string[]; p_store_id: string }
        Returns: string
      }
      create_store: { Args: { p_payload: Json }; Returns: string }
      expire_unpaid_orders: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      get_invitation: { Args: { p_token: string }; Returns: Json }
      get_order_tracking: { Args: { p_token: string }; Returns: Json }
      get_tracking: { Args: { p_token: string }; Returns: Json }
      has_store_permission: {
        Args: { p_perm: string; p_store: string }
        Returns: boolean
      }
      haversine_km: {
        Args: { lat1: number; lat2: number; lng1: number; lng2: number }
        Returns: number
      }
      is_active_user: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_platform_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_store_courier: { Args: { p_store: string }; Returns: boolean }
      is_store_courier_of: { Args: { p_courier: string }; Returns: boolean }
      is_store_member: { Args: { p_store: string }; Returns: boolean }
      is_store_owner: { Args: { p_store: string }; Returns: boolean }
      is_valid_phone: { Args: { p: string }; Returns: boolean }
      job_courier_position: { Args: { p_job_id: string }; Returns: Json }
      log_activity: {
        Args: {
          p_action: string
          p_entity_id: string
          p_entity_type: string
          p_metadata?: Json
          p_store: string
        }
        Returns: undefined
      }
      maintain_courier_states: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      mark_preorder_arrived: {
        Args: { p_note?: string; p_product_id: string }
        Returns: number
      }
      my_courier_id: { Args: Record<PropertyKey, never>; Returns: string }
      new_tracking_token: { Args: Record<PropertyKey, never>; Returns: string }
      normalize_phone: { Args: { p: string }; Returns: string }
      order_transition_allowed: {
        Args: {
          p_from: Database["public"]["Enums"]["order_status"]
          p_to: Database["public"]["Enums"]["order_status"]
        }
        Returns: boolean
      }
      place_storefront_order: {
        Args: { p_payload: Json; p_store_slug: string }
        Returns: Json
      }
      purge_location_history: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      random_code: { Args: { p_len: number }; Returns: string }
      record_payment: { Args: { p_payload: Json }; Returns: string }
      remove_store_member: {
        Args: { p_store_id: string; p_user_id: string }
        Returns: undefined
      }
      report_courier_location: {
        Args: {
          p_accuracy?: number
          p_heading?: number
          p_lat: number
          p_lng: number
          p_recorded_at?: string
          p_speed?: number
        }
        Returns: Json
      }
      request_subscription: {
        Args: {
          p_method: Database["public"]["Enums"]["payment_method"]
          p_months: number
          p_note?: string
          p_payer_phone: string
          p_payment_reference: string
          p_plan_code: string
          p_store_id: string
        }
        Returns: string
      }
      revoke_invitation: {
        Args: { p_invitation_id: string }
        Returns: undefined
      }
      server_confirm_online_payment: {
        Args: {
          p_amount?: number
          p_any_reference: string
          p_fee?: number
          p_provider_reference?: string
          p_secret: string
          p_succeeded: boolean
        }
        Returns: Json
      }
      server_tick_begin: { Args: { p_secret: string }; Returns: boolean }
      server_claim_payouts: { Args: { p_limit?: number; p_secret: string }; Returns: Json }
      server_payouts_to_check: { Args: { p_secret: string }; Returns: Json }
      server_payout_result: {
        Args: {
          p_error?: string
          p_fee?: number
          p_payout_id: string
          p_provider_reference?: string
          p_secret: string
          p_status: string
        }
        Returns: string
      }
      server_pending_collections: { Args: { p_secret: string }; Returns: Json }
      server_get_subscription_payment: { Args: { p_reference: string; p_secret: string }; Returns: Json }
      server_pending_subscription_payments: { Args: { p_secret: string }; Returns: Json }
      server_confirm_subscription_payment: {
        Args: {
          p_amount?: number
          p_fee?: number
          p_provider_reference?: string
          p_reference: string
          p_secret: string
          p_succeeded: boolean
        }
        Returns: string
      }
      start_subscription_payment: {
        Args: {
          p_method: Database["public"]["Enums"]["payment_method"]
          p_months: number
          p_payer_phone: string
          p_plan_code: string
          p_store_id: string
        }
        Returns: Json
      }
      confirm_order_received: { Args: { p_key?: string; p_token: string }; Returns: Json }
      request_order_refund: { Args: { p_key?: string; p_reason: string; p_token: string }; Returns: Json }
      order_buyer_status: { Args: { p_key: string; p_token: string }; Returns: boolean }
      server_add_buyer_key: { Args: { p_key_hash: string; p_secret: string; p_transaction_id: string }; Returns: undefined }
      get_store_balance: { Args: { p_store_id: string }; Returns: Json }
      request_vendor_withdrawal: { Args: { p_amount: number; p_store_id: string }; Returns: Json }
      admin_cancel_withdrawal: { Args: { p_note: string; p_payout_id: string }; Returns: undefined }
      vendor_respond_refund: { Args: { p_accept: boolean; p_note?: string; p_order_id: string }; Returns: undefined }
      admin_resolve_escrow: { Args: { p_decision: string; p_escrow_id: string; p_note: string }; Returns: undefined }
      admin_retry_payout: { Args: { p_payout_id: string }; Returns: undefined }
      admin_payments_overview: { Args: Record<PropertyKey, never>; Returns: Json }
      get_store_payout_account: { Args: { p_store_id: string }; Returns: Json }
      set_store_payout_account: {
        Args: { p_holder_name: string; p_phone: string; p_service: string; p_store_id: string }
        Returns: undefined
      }
      server_create_online_payment: {
        Args: {
          p_method: Database["public"]["Enums"]["payment_method"]
          p_payer_phone?: string
          p_provider: string
          p_secret: string
          p_tracking_token: string
        }
        Returns: Json
      }
      server_get_online_payment: {
        Args: { p_any_reference: string; p_secret: string }
        Returns: Json
      }
      server_payments_ready: {
        Args: { p_secret: string }
        Returns: boolean
      }
      server_latest_online_payment: {
        Args: { p_secret: string; p_tracking_token: string }
        Returns: Json
      }
      server_set_payment_external_reference: {
        Args: {
          p_external_reference: string
          p_reference: string
          p_secret: string
        }
        Returns: undefined
      }
      set_order_items: {
        Args: { p_items: Json; p_order_id: string }
        Returns: undefined
      }
      set_order_status: {
        Args: {
          p_note?: string
          p_order_id: string
          p_status: Database["public"]["Enums"]["order_status"]
        }
        Returns: undefined
      }
      setting_bool: {
        Args: { p_default: boolean; p_key: string }
        Returns: boolean
      }
      setting_int: {
        Args: { p_default: number; p_key: string }
        Returns: number
      }
      shares_store_with: { Args: { p_user: string }; Returns: boolean }
      store_add_courier: {
        Args: { p_payload: Json; p_store_id: string }
        Returns: Json
      }
      store_courier_board: {
        Args: { p_store_id: string }
        Returns: {
          account_status: Database["public"]["Enums"]["courier_account_status"]
          active_jobs: number
          active_jobs_here: number
          availability: Database["public"]["Enums"]["courier_availability"]
          courier_id: string
          created_at: string
          delivered_30d: number
          effective_status: string
          full_name: string
          kind: Database["public"]["Enums"]["courier_kind"]
          last_accuracy: number
          last_lat: number
          last_lng: number
          last_location_at: string
          last_seen_at: string
          linked: boolean
          membership_status: Database["public"]["Enums"]["membership_status"]
          phone: string
          vehicle_plate: string
          vehicle_type: string
          zone: string
          zone_lat: number
          zone_lng: number
          zone_radius_km: number
        }[]
      }
      store_courier_count: { Args: { p_store_id: string }; Returns: number }
      store_courier_performance: {
        Args: { p_from: string; p_store_id: string; p_to: string }
        Returns: {
          avg_delivery_minutes: number
          courier_id: string
          courier_name: string
          delivered_count: number
          failed_count: number
        }[]
      }
      store_create_courier_invite: {
        Args: { p_courier_id: string; p_store_id: string }
        Returns: string
      }
      store_daily_series: {
        Args: {
          p_from: string
          p_store_id: string
          p_to: string
          p_tz?: string
        }
        Returns: {
          bucket_day: string
          delivered_count: number
          failed_count: number
          orders_count: number
          revenue_amount: number
        }[]
      }
      store_dashboard_stats: {
        Args: { p_from: string; p_store_id: string; p_to: string }
        Returns: Json
      }
      store_plan: {
        Args: { p_store_id: string }
        Returns: {
          code: string
          currency: string
          is_public: boolean
          max_couriers: number
          max_staff: number
          price_monthly: number
          sort_order: number
          tracking: Database["public"]["Enums"]["tracking_level"]
          updated_at: string
          updated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "plans"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      store_plan_code: { Args: { p_store_id: string }; Returns: string }
      store_plan_info: { Args: { p_store_id: string }; Returns: Json }
      store_set_courier_access: {
        Args: { p_active: boolean; p_courier_id: string; p_store_id: string }
        Returns: undefined
      }
      store_staff_count: { Args: { p_store_id: string }; Returns: number }
      store_top_products: {
        Args: {
          p_from: string
          p_limit?: number
          p_store_id: string
          p_to: string
        }
        Returns: {
          product_name: string
          quantity_sold: number
          revenue_amount: number
        }[]
      }
      store_update_courier: {
        Args: { p_courier_id: string; p_payload: Json; p_store_id: string }
        Returns: undefined
      }
      submit_tracking_claim: {
        Args: {
          p_category: string
          p_description: string
          p_name: string
          p_phone: string
          p_token: string
        }
        Returns: string
      }
      try_uuid: { Args: { p: string }; Returns: string }
      unassign_courier: { Args: { p_job_id: string }; Returns: undefined }
      update_member_permissions: {
        Args: { p_permissions: string[]; p_store_id: string; p_user_id: string }
        Returns: undefined
      }
    }
    Enums: {
      assignment_status: "offered" | "accepted" | "declined" | "revoked"
      claim_status: "open" | "investigating" | "resolved" | "rejected"
      courier_account_status:
        | "invited"
        | "pending_review"
        | "active"
        | "suspended"
        | "rejected"
      courier_availability: "available" | "unavailable"
      courier_kind: "private" | "platform"
      invitation_kind: "staff" | "courier"
      job_source: "store_order" | "on_demand"
      job_status:
        | "pending"
        | "offered"
        | "accepted"
        | "picked_up"
        | "in_transit"
        | "delivered"
        | "failed"
        | "cancelled"
      membership_status: "active" | "suspended"
      order_source: "storefront" | "whatsapp" | "manual" | "phone" | "other"
      order_status:
        | "awaiting_payment"
        | "new"
        | "confirmed"
        | "awaiting_arrival"
        | "preparing"
        | "ready_for_pickup"
        | "handed_to_courier"
        | "in_transit"
        | "delivered"
        | "cancelled"
        | "delivery_failed"
      payment_method:
        | "cash_on_delivery"
        | "manual"
        | "orange_money"
        | "mtn_momo"
        | "other"
      payment_status: "unpaid" | "pending" | "partial" | "paid" | "refunded"
      product_status: "active" | "inactive" | "archived"
      store_role: "owner" | "staff"
      store_status: "active" | "suspended"
      subscription_status: "pending" | "active" | "rejected" | "cancelled"
      tracking_level: "none" | "status" | "live"
      transaction_status:
        | "pending"
        | "confirmed"
        | "failed"
        | "refunded"
        | "cancelled"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      assignment_status: ["offered", "accepted", "declined", "revoked"],
      claim_status: ["open", "investigating", "resolved", "rejected"],
      courier_account_status: [
        "invited",
        "pending_review",
        "active",
        "suspended",
        "rejected",
      ],
      courier_availability: ["available", "unavailable"],
      courier_kind: ["private", "platform"],
      invitation_kind: ["staff", "courier"],
      job_source: ["store_order", "on_demand"],
      job_status: [
        "pending",
        "offered",
        "accepted",
        "picked_up",
        "in_transit",
        "delivered",
        "failed",
        "cancelled",
      ],
      membership_status: ["active", "suspended"],
      order_source: ["storefront", "whatsapp", "manual", "phone", "other"],
      order_status: [
        "awaiting_payment",
        "new",
        "confirmed",
        "awaiting_arrival",
        "preparing",
        "ready_for_pickup",
        "handed_to_courier",
        "in_transit",
        "delivered",
        "cancelled",
        "delivery_failed",
      ],
      payment_method: [
        "cash_on_delivery",
        "manual",
        "orange_money",
        "mtn_momo",
        "other",
      ],
      payment_status: ["unpaid", "pending", "partial", "paid", "refunded"],
      product_status: ["active", "inactive", "archived"],
      store_role: ["owner", "staff"],
      store_status: ["active", "suspended"],
      subscription_status: ["pending", "active", "rejected", "cancelled"],
      tracking_level: ["none", "status", "live"],
      transaction_status: [
        "pending",
        "confirmed",
        "failed",
        "refunded",
        "cancelled",
      ],
    },
  },
} as const
