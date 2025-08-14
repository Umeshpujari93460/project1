odoo.define('hr_xploria.employee.leave.management', function(require) {
    "use strict";
    var core = require('web.core');
    var AbstractAction = require('web.AbstractAction');
    var rpc = require('web.rpc');
    var QWeb = core.qweb;
    var ajax = require('web.ajax');
    var session = require('web.session');
    var framework = require('web.framework');
    
    //Employee Leave Tree View Action
    var hrms_employee_leave_tree_view_action = AbstractAction.extend({
        init: function(parent, options) {
            var self = this;
            self._super(parent, options);
            this.filter_dict = {};
            this.form_action_id = false;
            self.search_data = {
                'order': 'ep.create_date desc',
                'start': 0,
                'length': 10
            };
        },

        events: {
            'click .hrms_create_leave_record': 'click_admin_create_employee_leave_form',
            'click .hrms_create_wfh_record': 'click_admin_create_employee_wfh_form',
            'click .employee_profile_tree': 'open_employee_profile_form_view',
            'change input[name="type_group_filter"]': 'change_type_group_filter',
        },

        start: function() {
            var self = this;
            self.$el.empty();
            rpc.query({
                model: 'hr.employee.leave',
                method: 'get_leave_management_data',
                args: [self.search_data],
            }).then(function(result) {
				$('.important_contact_li').hide();
				$('.headerKeyAttributes').show()
                $('.headerKeyAttributes').empty().append(QWeb.render('EmployeeLeaveTreeHeader',{ 'session': session}));
                var totalRecords = result.count;
                self.form_action_id = result['form_action_id'];
                self.fields = ["employee_internal_id", "type", "employee_name", "from_date", "to_date", "lt.name", "status", "no_of_days"];
                var main_search = "";
                self.$el.append(QWeb.render('EmployeeProfileLeaveTreeView', {
                    result: result.data, 'session': session
                }));
                var employee_leave_data_table = self.$el.find("#employee_profile_leave_tree_view_table").dataTable({
                    paging: true,
                    searching: true,
                    info: true,
                    "bLengthChange" : false,
                    "processing": true,
                    "serverSide": true,
                    "oLanguage": {
                       "sInfo" : " _START_ - _END_ of _TOTAL_ entries", 
                    },
                    fnRowCallback: function(nRow, aData, iDisplayIndex) {
                        return nRow;
                    },
                    
                    // Will show datatable info only if the record count is more than 10
                    "fnDrawCallback": function(oSettings) {
                        if (totalRecords <= 10) {$('.dataTables_paginate').hide();}
                        else{$('.dataTables_paginate').show();}
                        if(totalRecords == 0){$('.dataTables_info').hide();}
                        else{$('.dataTables_info').show();}
                    },
                    
                    "ajax": function(data, callback, settings) {
                        var searchData = {};
                        var selectedStatus = [];
                        searchData.start = data.start;
                        searchData.length = data.length;
                        searchData.order = self.fields[data.order[0].column] + ' ' + data.order[0].dir;
                        var filter_dict = {};
                        var dtsr = '';
                        $('input:checkbox[name=type_group_filter]:checked').each(function(index){
                            selectedStatus[index] = $(this).val();
                        });
                        //console.log(selectedStatus);
                        filter_dict['type_filter']=selectedStatus;

                        if (data.search.value.length > 0) {
                            dtsr = (self.$el.find('#employee_leave_search_filter').val().trim());
                            //var vall = dtsr.split(',');
                            filter_dict['global_search_value'] = (dtsr).trim();
                            searchData.search = JSON.stringify(filter_dict);
                        } else {
                            filter_dict['company_id'] = self.$el.find("#company_select_id").val();
                            filter_dict['global_search_value'] = (dtsr).trim();
                            searchData.search = JSON.stringify(filter_dict);
                        }
                        // replacing quotes to avoid issue in query
                        searchData.search = searchData.search.replace("'", "''");
                        if (self.filter_dict) {
                            $("input[aria-controls=employee_profile_tree_view_table]").val(self.filter_dict['global_search_value'])
                        }
                        searchData.globalSearch = self.globalSearch;
                        rpc.query({
                            model: 'hr.employee.leave',
                            method: 'get_leave_management_data',
                            args: [searchData],
                        }).then(function(result) {
                            totalRecords = result.count;
                            var resultData = {};
                            resultData['draw'] = data['draw'];
                            resultData['recordsTotal'] = totalRecords;
                            resultData['recordsFiltered'] = totalRecords;
                            resultData['data'] = result.data;
                            callback(resultData);
                            $('[data-bs-toggle="tooltip"]').each(function() {
                                var options = {html: true, title: $(this).attr('ttitle')};
                                $(this).tooltip(options);
                            });
                        });
                    },
                    
                    createdRow: function(row, data, index) {
                        if (self.filter_dict) {
                            $("input[aria-controls=employee_profile_tree_view_table]").val(self.filter_dict['global_search_value'])
                        }
                        if (!$(row).hasClass('employee_profile_tree')) {
                            var renRow = QWeb.render('employee_profile_leave_new_row', {res: data});
                            var newRow = jQuery.parseHTML(renRow)[1].cells;
                            var i = 0;
                            $(row).find('td').each(function() {
                                $(this).html(newRow[i].innerHTML);
                                $(this).attr("style",$(newRow[i]).attr("style")); 
                                if(i==1){
                                    $(this).addClass('type');
                                }
                                i++;
                            });
                            $(row).attr('id', data[0]);
                            $(row).addClass('employee_profile_tree');
                        }
                        var count = 0;
                        $('[data-bs-toggle="tooltip"]').each(function() {
                            var options = {html: true, title: $(this).attr('ttitle')};
                            $(this).tooltip(options);
                        });
                    },
                    
                    deferLoading: totalRecords
                });
                $('#employee_leave_search_filter').bind('keyup', function(event) {
                    self.filter_dict['global_search_value'] = $('#employee_leave_search_filter').val();
                    var employee_profile_leave_tree_view_table_search = self.$el.find('#employee_profile_leave_tree_view_table').DataTable();
				    employee_profile_leave_tree_view_table_search.search(self.filter_dict).draw();
                });
                self.$el.find('.dataTables_filter input').attr("placeholder", "Search...");
                self.$el.find('.dataTables_filter').hide();
            });
         },

         change_type_group_filter: function(event){
            var self = this;
            var selectedStatus=[];
            var employee_profile_leave_tree_view_table_search = self.$el.find('#employee_profile_leave_tree_view_table').DataTable();

            // console.log($(event.currentTarget).val());
            if($(event.currentTarget).val()=="All"){
                $('input:checkbox[name=type_group_filter]').prop('checked',false)
				self.$el.find('#type_all').prop('checked',true);
            }
            else if($(event.currentTarget).val()=="Work From Home"){
                $('input:checkbox[name=type_group_filter]').prop('checked',false)
				self.$el.find('#type_wfh').prop('checked',true);
            }
            else if($(event.currentTarget).val()=="Leave"){
                $('input:checkbox[name=type_group_filter]').prop('checked',false)
				self.$el.find('#type_leave').prop('checked',true);
            }
            $('input:checkbox[name=type_group_filter]:checked').each(function(index){
				selectedStatus[index] = $(this).val();
	        });

			employee_profile_leave_tree_view_table_search.search(selectedStatus).draw();
            self.$el.find('.check_all').prop('checked', false);
			self.$el.find('.chk').prop('checked', false);
         },

        click_admin_create_employee_leave_form: function(event) {
            var self = this;
            self.do_action({
                'type': 'ir.actions.client',
                'tag': 'hr.xploria.employee.leave.form.view',
                'target': 'current',
                'id': self.form_action_id,
                'form_id': $(event.currentTarget).closest('tr').attr('id'),
                'is_create': true,
            });
            self.destroy();
        },

        click_admin_create_employee_wfh_form: function(event) {
            var self = this;
            self.do_action({
                'type': 'ir.actions.client',
                'tag': 'hr.xploria.employee.leave.form.view',
                'target': 'current',
                'id': self.form_action_id,
                'form_id': $(event.currentTarget).closest('tr').attr('id'),
                'is_create': true,
                'isWFH': true,
            });
            self.destroy();
        },

        open_employee_profile_form_view: function(event) {
            var self = this;
            var isWFH = false;
            sessionStorage.setItem('leave_data_id', JSON.stringify({
                "id": $(event.currentTarget).closest('tr').attr('id')
            }));
            if($(event.currentTarget).closest('tr').find('.type').text().trim() == 'Work From Home'){
                isWFH = true;
            }
//            console.log(isWFH);
            self.do_action({
                'type': 'ir.actions.client',
                'tag': 'hr.xploria.employee.leave.form.view',
                'target': 'current',
                'form_id': $(event.currentTarget).closest('tr').attr('id'),
                'id': self.form_action_id,
                'isWFH': isWFH,
            });
            self.destroy();
        },
         
        destroy: function() {
            $('.headerKeyAttributes').empty();
            this._super.apply(this, arguments);
        },
     });
         
    //Candidate Leave Form View
    var hrms_employee_leave_form_view_action = AbstractAction.extend({
        init: function(parent, options) {
            var self = this;
            self._super(parent, options);
            if (options && options['context'] && options['context']['is_employee'])
                self.is_employee = true;
            else
                self.is_employee = false;
            self.LeaveId = options.form_id || false;
            self.is_create = options.is_create || false;
            self.isFromScreen = options.fromScreen || false;
            self.isWFH = options.isWFH || false;
            if (self.is_create == false && self.is_employee == false) {
                if (sessionStorage.getItem('leave_data_id') === null) {
                    this.do_action({
                        type: 'ir.actions.client',
                        tag: 'hr.xploria.employee.leave.tree.view',
                        target: 'current',
                    });
                } else {
                    var employee_leave_session = JSON.parse(sessionStorage.getItem('leave_data_id'));
                    self.LeaveId = employee_leave_session['id'];
                }
            }
        },

        events: {
            'click .evi-calender-alt-2': 'click_init_calendar_icon',
            'click #leave_form_back': 'click_leave_form_back',
            'click #delete_employee_leave_form': 'click_delete_employee_leave_form',
            'click .action_save_leave_form': 'click_action_save_leave_form',
            'click .action_submit_leave_form': 'click_action_submit_leave_form',
            'change #employee_leave_from_date': 'change_leaves_dates',
            'change #is_from_date_partial_leave': 'change_leaves_dates',
            'change #is_to_date_partial_leave': 'change_leaves_dates',
            'change #employee_leave_to_date': 'change_leaves_dates',
            'change #leave_type': 'change_leave_type',
            'click #emp_leave_reject_form': 'click_emp_leave_reject_form',
            'click #emp_leave_approve_form': 'emp_leave_approve_form',
        },
        
        start: function() {
            var self = this;
            self.$el.empty();
            self.dpds = [{
                    'model': 'leave.type',
                    'fields': ["id", "name"],
                    'filter': 'name',
                    'operator': 'ilike',
                    'elementId': '#leave_type',
                    'event': ['keyup'],
                    'sorting_field': ["id"],
                },
            ];
            rpc.query({
                model: 'hr.employee.leave',
                method: 'get_leave_management_details',
                args: [{
                    'employee_leave_id': parseInt(self.LeaveId),
                    'is_employee': self.is_employee,
                }],
                }).then(function(result) {
                    //console.log("result", result)
                    var employee_leave_data = result['employee_leave_obj'];
                    self.data = employee_leave_data || [];
                    $('.important_contact_li').hide();
                    $('.headerKeyAttributes').show();
                    $('.headerKeyAttributes').empty().append(QWeb.render('LeaveProfileFormHeader', {
                        session: session, recordId: self.LeaveId, data: self.data, isWFH: self.isWFH,
                    }));
                    self.$el.append(QWeb.render('EmployeeLeaveFormView', {
                        data: self.data, session: session, isWFH: self.isWFH,
                    }));
                    self.$el.find(".date-picker").each(function() {
                        $(this).datepicker({
                            format: 'dd/mm/yyyy',
                            autoclose: true,
                            todayBtn: "linked",
                            maxViewMode: 'years',
                            //endDate : new Date(),
                        });
                    });
                    if(self.data[14] == true){
                        self.$el.find(".comp_leaves").removeClass('d-none');
                    }
                    self.dpd_load(self.data);
                    if(self.data[5] != 'Initiated' && !session.is_admin && self.is_create==false){
                        self.$el.find('input').attr("disabled", true);
                        self.$el.find('select').attr("disabled", true);
                        CKEDITOR.on("instanceReady", function(event){
                        	if(CKEDITOR.instances['leave_reason_editor'] != undefined)
                        		CKEDITOR.instances['leave_reason_editor'].setReadOnly(true);
                        	if(CKEDITOR.instances['leave_rejection_reason_editor'] != undefined)
                        		CKEDITOR.instances['leave_rejection_reason_editor'].setReadOnly(true);
                        });
                        $('.header_buttons:not(.delete_company_profile_button)').attr("disabled", true);
                    } else {
						CKEDITOR.on("instanceReady", function(event){
							if(CKEDITOR.instances['leave_reason_editor'] != undefined)
								CKEDITOR.instances['leave_reason_editor'].setReadOnly(false);
							if(CKEDITOR.instances['leave_rejection_reason_editor'] != undefined)
                        		CKEDITOR.instances['leave_rejection_reason_editor'].setReadOnly(false);
                        });
					}
                });
        },
        
        dpd_load: function(data) {
            var self = this;
            var dpds = self.dpds;
            $.each(dpds, function(index) {
                var dpd = dpds[index];
                if ($(dpd.elementId).closest('.modal-content').length != 0)
                    var dropdownParent = $(dpd.elementId).closest('.modal-content');
                else
                    var dropdownParent = $(document.body)
                self.$(dpd.elementId).select9({
                    ajax: {
                        url: function(params) {
                            return '/FetchDropdownData';
                        },
                        quietMillis: 200,
                        data: function(params) {
                            var query = {
                                search: params.term, //search term
                                page: params.page - 1 || 0, // page number
                                fields: dpd.fields,
                                model: dpd.model,
                                filterFields: dpd.filter,
                                operator: dpd.operator,
                                sorting_field: dpd.sorting_field
                            }
                            if (dpd.elementId == '#leave_type') {
                                query['current_field_id'] = dpd.elementId;
                                //query['dependent_value'] = self.$('#employee_permanent_address_country_id').val();
                            }
                            return query;
                        },
                        processResults: function(data, params) {
                            var results = [];
                            //var index = 0
                            var total_count = 0;
                            var page = params.page || 1;
                            var ip_data = jQuery.parseJSON(data)
                            total_count = ip_data.total_count
                            return {
                                results: ip_data.results,
                                pagination: {
                                    more: (page * 10) < total_count
                                }
                            };
                        }
                    },
                    dropdownParent: dropdownParent
                }).on('select9:opening', function(e) {
                    $(this).data('select9').$dropdown.find(':input.select9-search__field').attr('placeholder', 'Search...');
                });
            });
        },
        
        click_init_calendar_icon : function(event){
            $(event.currentTarget).parent('a').siblings('input').focus();
            $(event.currentTarget).parent('a').siblings('input').datepicker('show');
        },
        
        click_leave_form_back: function(){
            var self = this;
            if(self.isFromScreen != false){
				this.do_action({
	                type: 'ir.actions.client',
	                tag: self.isFromScreen,
	                target: 'current',
	            });
	            self.destroy();
			}
			else{
				this.do_action({
	                type: 'ir.actions.client',
	                tag: 'hr.xploria.employee.leave.tree.view',
	                target: 'current',
	            });
	            self.destroy();
			}
            
        },
        
        emp_leave_approve_form: function(event) {
            var self = this;
            swal({
	              title: "Do you want to approve?",
	              type: "warning",
	              showCancelButton: true,
	              confirmButtonText: "Yes, Proceed!",
	              confirmButtonColor: "var(--color-primary-dft)",
	              closeOnConfirm: true,
	            },
	            function(isconfirm){
					if(isconfirm){
			            rpc.query({
			                model: 'hr.employee.leave',
			                method: 'approve_employee_leave',
			                args: [parseInt(self.LeaveId)],
			            }).then(function(result) {
			                $.toast({
                                heading: 'Success',
                                text: "Approved Successfully",
                                showHideTransition: 'slide',
                                icon: 'success',
                                position: 'top-right', 
                                loader: true,  
                                hideAfter : 3000, 
                                stack : 1,
                                loaderBg: '#FFB91D'  
                            });
                            self.start();
			            });
	    			}
        		}
            );
        },
        
        click_emp_leave_reject_form: function(event) {
            var self = this;
            self.do_action({
                'type': 'ir.actions.client',
                'tag': 'hr.xploria.employee.leave.reject.view',
                'target': 'new',
                'name': 'Leave Rejection',
                'fromScreen' : 'hr.xploria.hrms.employee.overview.dashboard',
                'leave_id': parseInt(self.LeaveId),
            },{'on_close':function(e){
                $.toast({
                    heading: 'Success',
                    text: "Rejected Successfully",
                    showHideTransition: 'slide',
                    icon: 'success',
                    position: 'top-right',
                    loader: true,
                    hideAfter : 3000,
                    stack : 1,
                    loaderBg: '#FFB91D'
                });
                self.start();
			}}).then(function(){
                $(".o_technical_modal.show").addClass("leave_rejection_modal");
                $(".o_technical_modal.show.leave_rejection_modal").find(".modal-dialog").addClass("modal-xl").removeClass("modal-lg");
                $(".leave_rejection_modal").find(".o_action").removeClass("o_action");
            });
            /*swal({
	              title: "Do you want to reject?",
	              type: "warning",
	              showCancelButton: true,
	              confirmButtonText: "Yes, Proceed!",
	              confirmButtonColor: "var(--color-primary-dft)",
	              closeOnConfirm: true,
	            },
	            function(isconfirm){
					if(isconfirm){
			            rpc.query({
			                model: 'hr.employee.leave',
			                method: 'reject_employee_leave',
			                args: [parseInt(self.LeaveId)],
			            }).then(function(result) {
			                $.toast({
                                heading: 'Success',
                                text: "Rejected Successfully",
                                showHideTransition: 'slide',
                                icon: 'success',
                                position: 'top-right', 
                                loader: true,  
                                hideAfter : 3000, 
                                stack : 1,
                                loaderBg: '#FFB91D'  
                            });
                            self.start();
			            });
		            }
	            }
            );*/
        },
        
        change_leave_type: function(event){
            var self = this;
            $.ajax({
                  type: 'POST',
                  url: "/get_leave_type_dates",
                  data: JSON.stringify({data_id: parseInt($(event.currentTarget).val())}),
                  beforeSend: function(xhr){xhr.setRequestHeader('Content-Type', 'application/json');},
                  dataType: "json",
                  success: function(data) {
                    console.log('data',data, data['result']);
                    framework.unblockUI();
                    if(data['result'] == true){
                        self.$el.find(".comp_leaves").removeClass('d-none');
                    }
                    else{
                        self.$el.find(".comp_leaves").addClass('d-none');
                    }
                  },
                  error:function(data) {
                      framework.unblockUI();
                  }
            });
        },
        
        change_leaves_dates: function(event){
           var self = this;
           var from_date = self.$el.find("#employee_leave_from_date").val();
           var to_date = self.$el.find("#employee_leave_to_date").val();
           var fromDateObj = moment(from_date, "DD/MM/YYYY", true)//.format('MM/DD/YYYY');
           var toDateObj = moment(to_date, "DD/MM/YYYY", true)//.format('MM/DD/YYYY');
           if(fromDateObj.isSame(toDateObj, 'day')){
                self.$el.find("#is_from_date_partial_leave").prop('checked', false);
                self.$el.find("#is_from_date_partial_leave").attr("disabled", true);
           } else {
                self.$el.find("#is_from_date_partial_leave").removeAttr('disabled');
           }
           if(fromDateObj.isAfter(toDateObj)){
                self.$el.find("#employee_leave_to_date").val('');
                self.$el.find("#employee_leave_to_date").addClass('border-danger');
                $.toast({
                    heading: 'Warning',
                    text: 'From Date is greater than To Date',
                    showHideTransition: 'slide',
                    icon: 'error',
                    position: 'top-right',
                    loader: true,
                    stack : 1,
                    hideAfter : 5000,
                    loaderBg: '#FFB91D'
                });
           } else {
                self.$el.find("#employee_leave_to_date").removeClass('border-danger');
           }
           var fromDateObj = moment(from_date, "DD/MM/YYYY", true).format('MM/DD/YYYY');
           var toDateObj = moment(to_date, "DD/MM/YYYY", true).format('MM/DD/YYYY');
           if(fromDateObj != 'Invalid date' && toDateObj != 'Invalid date'){
               const d1 = new Date(fromDateObj);
               const d2 = new Date(toDateObj);
               var diff = getSundayDatesCount(d1, d2);
               if(self.$el.find("#is_from_date_partial_leave").prop('checked')){diff = diff - 0.5}
               if(self.$el.find("#is_to_date_partial_leave").prop('checked')){diff = diff - 0.5}
               self.$el.find("#no_of_leaves").val(diff);
               self.$el.find(".age_span").text(diff)
               return diff;
           }
        },
        
        click_action_submit_leave_form: function(event){
           var self = this;
           var check_flag = true;
           $(".submit_leave_profile_header").attr("disabled", true);
           $(".action_submit_leave_form").attr("disabled", true);
           var leaveObj = self.get_form_data();
           if(!leaveObj['from_date'] || leaveObj['from_date'] == undefined){
                self.$el.find("#employee_leave_from_date").addClass('border-danger');
                check_flag = false;
           }
           else{
            self.$el.find("#employee_leave_from_date").removeClass('border-danger');
           }
           if(!leaveObj['to_date'] || leaveObj['to_date'] == undefined){
                self.$el.find("#employee_leave_to_date").addClass('border-danger');
                check_flag = false;
           }
           else{
            self.$el.find("#employee_leave_to_date").removeClass('border-danger');
           }
           if(!leaveObj['leave_reason'] || leaveObj['leave_reason'] == undefined){
                self.$el.find("#cke_leave_reason_editor").addClass('border-danger');
                check_flag = false;
           }
           else{
            self.$el.find("#cke_leave_reason_editor").removeClass('border-danger');
           }
           if(leaveObj['leave_type_id'] == ''){
                self.$el.find("#leave_type").siblings(".select9-container").find(".select9-selection").addClass('border-danger');
                check_flag = false;
           }
           else{
            self.$el.find("#leave_type").siblings(".select9-container").find(".select9-selection").removeClass('border-danger');
           }
           if(!self.$el.find(".comp_leaves").hasClass("d-none")){
                  if(!leaveObj['comp_from_date'] || leaveObj['comp_from_date'] == undefined){
                        self.$el.find("#employee_leave_comp_from_date").addClass('border-danger');
                        check_flag = false;
                   }
                   else{
                    self.$el.find("#employee_leave_comp_from_date").removeClass('border-danger');
                   }
                   if(!leaveObj['comp_to_date'] || leaveObj['comp_to_date'] == undefined){
                        self.$el.find("#employee_leave_comp_to_date").addClass('border-danger');
                        check_flag = false;
                   }
                   else{
                    self.$el.find("#employee_leave_comp_to_date").removeClass('border-danger');
                   }
           }
           if(check_flag == true){
        	   swal({
                   title: "Warning",
                     text: "Do you really want to Submit the record ?",
                     type: "warning",
                     showCancelButton: true,
                     confirmButtonText: "Yes, Proceed!",
                     confirmButtonColor: "var(--color-primary-dft)",
                     closeOnConfirm: true,
                   },
                   function(isconfirm){
	                   	if(isconfirm){
	                   		rpc.query({
	                            model: 'hr.employee.leave', 
	                            method: 'submit_employee_leave_data', 
	                            args:[leaveObj],
	                        }).then(function(result){ 
	                               $.toast({
	                                    heading: 'Success',
	                                    text: "Submitted Successfully",
	                                    showHideTransition: 'slide',
	                                    icon: 'success',
	                                    position: 'top-right', 
	                                    loader: true,  
	                                    hideAfter : 3000, 
	                                    stack : 1,
	                                    loaderBg: '#FFB91D'  
	                                });
	                                self.LeaveId = result;
	                                self.start();
	                        }).guardedCatch(function(error, event) {
                                $(".submit_leave_profile_header").removeAttr('disabled');
                                $(".action_submit_leave_form").removeAttr('disabled');
                            });;
	                   	} else {
	                   	    $(".submit_leave_profile_header").removeAttr('disabled');
	                   	    $(".action_submit_leave_form").removeAttr('disabled');
	                   	}
                   })
            } else {
                $(".submit_leave_profile_header").removeAttr('disabled');
                $(".action_submit_leave_form").removeAttr('disabled');
            }
        },
        
        click_action_save_leave_form: function(event){
           var self = this;
           var check_flag = true;
           var leaveObj = self.get_form_data();
           $(".save_leave_profile_header").attr("disabled", true);
           $(".action_save_leave_form").attr("disabled", true);
           if(!leaveObj['from_date'] || leaveObj['from_date'] == undefined){
                self.$el.find("#employee_leave_from_date").addClass('border-danger');
                check_flag = false;
           }
           else{
            self.$el.find("#employee_leave_from_date").removeClass('border-danger');
           }
           if(!leaveObj['to_date'] || leaveObj['to_date'] == undefined){
                self.$el.find("#employee_leave_to_date").addClass('border-danger');
                check_flag = false;
           }
           else{
            self.$el.find("#employee_leave_to_date").removeClass('border-danger');
           }
           if(!leaveObj['leave_reason'] || leaveObj['leave_reason'] == undefined){
                self.$el.find("#cke_leave_reason_editor").addClass('border-danger');
                check_flag = false;
           }
           else{
            self.$el.find("#cke_leave_reason_editor").removeClass('border-danger');
           }
           if(leaveObj['leave_type_id'] == ''){
                self.$el.find("#leave_type").siblings(".select9-container").find(".select9-selection").addClass('border-danger');
                check_flag = false;
           }
           else{
            self.$el.find("#leave_type").siblings(".select9-container").find(".select9-selection").removeClass('border-danger');
           }
           if(!self.$el.find(".comp_leaves").hasClass("d-none")){
                  if(!leaveObj['comp_from_date'] || leaveObj['comp_from_date'] == undefined){
                        self.$el.find("#employee_leave_comp_from_date").addClass('border-danger');
                        check_flag = false;
                   }
                   else{
                    self.$el.find("#employee_leave_comp_from_date").removeClass('border-danger');
                   }
                   if(!leaveObj['comp_to_date'] || leaveObj['comp_to_date'] == undefined){
                        self.$el.find("#employee_leave_comp_to_date").addClass('border-danger');
                        check_flag = false;
                   }
                   else{
                    self.$el.find("#employee_leave_comp_to_date").removeClass('border-danger');
                   }
           }
           if(check_flag == true){
               rpc.query({
                   model: 'hr.employee.leave',
                   method: 'save_employee_leave_data',
                   args:[leaveObj],
               }).then(function(result){
                   $.toast({
                        heading: 'Success',
                        text: "Saved Successfully",
                        showHideTransition: 'slide',
                        icon: 'success',
                        position: 'top-right',
                        loader: true,
                        hideAfter : 3000,
                        stack : 1,
                        loaderBg: '#FFB91D'
                    });
                    self.LeaveId = result;
                    self.start();
                    $(".save_leave_profile_header").removeAttr('disabled');
                    $(".action_save_leave_form").removeAttr('disabled');
                }).guardedCatch(function(error, event) {
                    $(".save_leave_profile_header").removeAttr('disabled');
                    $(".action_save_leave_form").removeAttr('disabled');
                });
            } else {
                $(".save_leave_profile_header").removeAttr('disabled');
                $(".action_save_leave_form").removeAttr('disabled');
            }
        },
        
        get_form_data: function(event){
            var self = this;
            var data = {};
            data['id'] = parseInt(self.LeaveId);
            data['from_date'] = self.$el.find("#employee_leave_from_date").val();
            data['to_date'] = self.$el.find("#employee_leave_to_date").val();
            data['comp_from_date'] = self.$el.find("#employee_leave_comp_from_date").val();
            data['comp_to_date'] = self.$el.find("#employee_leave_comp_to_date").val();
            data['leave_reason'] = CKEDITOR.instances['leave_reason_editor'].getData();
            if(session.is_admin)
                data['rejected_reason'] = CKEDITOR.instances['leave_rejection_reason_editor'].getData();
            data['is_from_date_partial_leave'] = self.$el.find("#is_from_date_partial_leave").prop('checked');
            data['is_to_date_partial_leave'] = self.$el.find("#is_to_date_partial_leave").prop('checked');
            if(!self.isWFH){
                data['leave_type_id'] = self.$el.find("#leave_type").val();
                data['type'] = 'Leave';
            } else {
                data['type'] = 'Work From Home'
            }
            data['no_of_days'] = parseFloat(self.$el.find("#no_of_leaves").val());
            return data;
        },
        
        click_delete_employee_leave_form: function(event){
           var self = this;
           var data = {};
            data['record_id'] = parseInt(self.LeaveId);
            swal({
                title: "Warning",
                  text: "Do you really want to delete the data?",
                  type: "warning",
                  showCancelButton: true,
                  confirmButtonClass: "btn-danger",
                  confirmButtonText: "Yes, Proceed!",
                  closeOnConfirm: true
                },
                function(isconfirm){
                    if(isconfirm){
                        if(data['record_id'] != ''){
                            rpc.query({
                                    model: 'hr.employee.leave', 
                                    method: 'delete_employee_leave_data', 
                                    args:[data],
                                }).then(function(result){ 
                                    framework.unblockUI();
                                    if(result){
                                        $.toast({
                                            heading: 'Success',
                                            text: 'Deleted Successfully',
                                            showHideTransition: 'slide',
                                            icon: 'success',
                                            position: 'top-right', 
                                            loader: true,  
                                            stack : 1,
                                            hideAfter : 5000, 
                                            loaderBg: '#FFB91D'  
                                        });
                                        self.LeaveId = false;
                                        self.do_action({
                                            type: 'ir.actions.client',
                                            tag: 'hr.xploria.employee.leave.tree.view',
                                            target: 'current',
                                        });
                                        self.destroy();
                                    }
                                    else{
                                        swal({
                                          title:'<h5 style="color:#ffbf00;">Warning on Delete <i class="fa fa-exclamation-triangle"></i></h5>',
                                          text: 'Record cannot be deleted.',
                                          icon: "error",
                                          html:true,
                                          button: "Ok!",
                                        });
                                        return false;
                                    }
                                });
                        }
                 }// isconfirm ends
            }); 
        },
        
        destroy: function() {
            $('.headerKeyAttributes').empty();
            //CKEDITOR.instances['leave_reason_editor'].destroy();
            if (CKEDITOR.instances.leave_reason_editor){
                CKEDITOR.instances['leave_reason_editor'].destroy();
            }
            this._super.apply(this, arguments);
        },
    });
    
    var company_holiday_list = AbstractAction.extend({
        init: function(parent, options) {
            var self = this;
            self._super(parent, options);
            //this.default_search_filter = 'Holiday List 2022 - Bangalore';
            this.search_data = {
                'order': 'det.date asc',
                'start': 0,
                'length': -1,
            };
        },

        events: {
			'change #holiday_list_search_filter' : 'change_holiday_list_search_filter',
        },

        start: function() {
            var self = this;
            self.$el.empty();
            self.dpds = [{
                    'model': 'holiday.list.header',
                    'fields': ["id", "name"],
                    'filter': 'name',
                    'operator': 'ilike',
                    'elementId': '#holiday_list_search_filter',
                    'event': ['keyup'],
                    'sorting_field': ["id"],
                },
            ];
            //self.search_data['search'] = JSON.stringify({'name':this.default_search_filter});
            rpc.query({
                model: 'holiday.list.header',
                method: 'get_company_holiday_list',
                args: [self.search_data],
            }).then(function(result) {
				$('.important_contact_li').hide();
                $('.headerKeyAttributes').empty().append(QWeb.render('companyHolidayListViewHeader',{ data : result.default_holiday_header_id ,'session': session}));
                var totalRecords = result.count;
                self.fields = ["det.date", "day", "det.description"];
	            self.$el.append(QWeb.render('companyHolidayListView', {
	                result: result.data, 'session': session
	            }));
	            self.dpd_load(self.data);
	            if(!self.$el.find('#holiday_list_search_filter').val()){
					var $option = $("<option selected></option>").val('').text(result['holiday_header_name']);
					$('#holiday_list_search_filter').append($option).trigger('change');
                }
                    
	            var holiday_list_table = self.$el.find("#company_holiday_list_view_table").dataTable({
                    paging: true,
                    searching: true,
                    info: true,
                    "bLengthChange" : false,
                    "processing": true,
                    "serverSide": true,
                    "oLanguage": {
                       "sInfo" : " _START_ - _TOTAL_ of _TOTAL_ entries", 
                    },
                    fnRowCallback: function(nRow, aData, iDisplayIndex) {
                        return nRow;
                    },
                    
                    // Will show datatable info only if the record count is more than 20
                    "fnDrawCallback": function(oSettings) {
                        if (totalRecords <= 20) {$('.dataTables_paginate').hide();}
                        else{$('.dataTables_paginate').show();}
                        if(totalRecords == 0){$('.dataTables_info').hide();}
                        else{$('.dataTables_info').show();}
                    },
                    
                    "ajax": function(data, callback, settings) {
                        var searchData = {};
                        searchData.start = data.start;
                        searchData.length = -1 ;
                        searchData.order = self.fields[data.order[0].column] + ' ' + data.order[0].dir;
                        var filter_dict = {};
                        var dtsr = '';
                        if (data.search.value.length > 0) {
							if(self.$el.find('#holiday_list_search_filter').val())
                            	filter_dict['header_id'] = self.$el.find('#holiday_list_search_filter').val();
                            else
                            	filter_dict['name'] = result['holiday_header_name']//self.default_search_filter
                            searchData.search = JSON.stringify(filter_dict);
                        } else {
                            if(self.$el.find('#holiday_list_search_filter').val())
                            	filter_dict['header_id'] = self.$el.find('#holiday_list_search_filter').val();
                            else
                            	filter_dict['name'] = result['holiday_header_name']//self.default_search_filter
                            searchData.search = JSON.stringify(filter_dict);
                        }
                        // replacing quotes to avoid issue in query
                        searchData.search = searchData.search.replace("'", "''");
                        if (self.filter_dict) {
                            $("input[aria-controls=company_holiday_list_view_table]").val(self.filter_dict['global_search_value'])
                        }
                        searchData.globalSearch = self.globalSearch;
                        rpc.query({
                             model: 'holiday.list.header',
				             method: 'get_company_holiday_list',
				             args: [searchData],
                        }).then(function(result) {
                            totalRecords = result.count;
                            var resultData = {};
                            resultData['draw'] = data['draw'];
                            resultData['recordsTotal'] = totalRecords;
                            resultData['recordsFiltered'] = totalRecords;
                            resultData['data'] = result.data;
                            callback(resultData);
                            $('[data-bs-toggle="tooltip"]').each(function() {
                                var options = {html: true, title: $(this).attr('ttitle')};
                                $(this).tooltip(options);
                            });
                        });
                    },
                    
                    createdRow: function(row, data, index) {
                        if (self.filter_dict) {
                            $("input[aria-controls=company_holiday_list_view_table]").val(self.filter_dict['global_search_value'])
                        }
                        if (!$(row).hasClass('company_holiday_list')) {
                            var renRow = QWeb.render('companyHolidayListViewRows', {res: data});
                            var newRow = jQuery.parseHTML(renRow)[1].cells;
                            var i = 0;
                            $(row).find('td').each(function() {
                                $(this).html(newRow[i].innerHTML);
                                $(this).attr("style",$(newRow[i]).attr("style")); 
                                i++;
                            });
                            $(row).attr('id', data[0]);
                            $(row).addClass('employee_profile_tree');
                        }
                        var count = 0;
                        $('[data-bs-toggle="tooltip"]').each(function() {
                            var options = {html: true, title: $(this).attr('ttitle')};
                            $(this).tooltip(options);
                        });
                    },
                    
                    deferLoading: totalRecords
                });
                //Removed the existing search box comes with jquery datatable plugin
                self.$el.find('.dataTables_filter').hide();
            }); //end of rpc
        },
        
        change_holiday_list_search_filter : function(event){
			var self = this;
			var filter_dict = {};
			if(self.$el.find('#holiday_list_search_filter').val() && typeof(self.$el.find('#holiday_list_search_filter').val()) != ''){
				filter_dict['header_id'] = self.$el.find('#holiday_list_search_filter').val();
				var company_holiday_list_view_table = self.$el.find('#company_holiday_list_view_table').DataTable();
				company_holiday_list_view_table.search(filter_dict['header_id']).draw();
			}
			else{
				return false;
			}
		},
        
        dpd_load: function(data) {
            var self = this;
            var dpds = self.dpds;
            $.each(dpds, function(index) {
                var dpd = dpds[index];
                if ($(dpd.elementId).closest('.modal-content').length != 0)
                    var dropdownParent = $(dpd.elementId).closest('.modal-content');
                else
                    var dropdownParent = $(document.body)
                self.$(dpd.elementId).select9({
                    ajax: {
                        url: function(params) {
                            return '/FetchDropdownData';
                        },
                        quietMillis: 200,
                        data: function(params) {
                            var query = {
                                search: params.term, //search term
                                page: params.page - 1 || 0, // page number
                                fields: dpd.fields,
                                model: dpd.model,
                                filterFields: dpd.filter,
                                operator: dpd.operator,
                                sorting_field: dpd.sorting_field
                            }
                            return query;
                        },
                        processResults: function(data, params) {
                            var results = [];
                            //var index = 0
                            var total_count = 0;
                            var page = params.page || 1;
                            var ip_data = jQuery.parseJSON(data)
                            total_count = ip_data.total_count
                            return {
                                results: ip_data.results,
                                pagination: {
                                    more: (page * 10) < total_count
                                }
                            };
                        }
                    },
                    dropdownParent: dropdownParent
                }).on('select9:opening', function(e) {
                    $(this).data('select9').$dropdown.find(':input.select9-search__field').attr('placeholder', 'Search...');
                });
            });
        },
        
        destroy: function() {
            $('.headerKeyAttributes').empty();
            this._super.apply(this, arguments);
        },
        
    });

    var hrms_employee_leave_reject_view_action = AbstractAction.extend({
        init: function(parent, options) {
            var self = this;
            self._super(parent, options);
            self.LeaveId = options.leave_id || false;
        },

        events: {
			'click .action_save_leave_rejection_form' : 'click_action_save_leave_rejection_form',
        },

        start: function() {
            var self = this;
            self.$el.empty();
            self.$el.append(QWeb.render('leaveRejectionPopupView', {'session': session}));
        },

        click_action_save_leave_rejection_form: function(event){
            var self = this;
            var rejection_reason = CKEDITOR.instances['leave_rejection_reason_editor'].getData();
            if(RemoveHTMLTags(rejection_reason).trim() != ''){
                self.$el.find('#cke_leave_rejection_reason_editor').removeClass('border-danger');
                swal({
                      title: "Do you want to reject?",
                      type: "warning",
                      showCancelButton: true,
                      confirmButtonText: "Yes, Proceed!",
                      confirmButtonColor: "var(--color-primary-dft)",
                      closeOnConfirm: true,
                    },
                    function(isconfirm){
                        if(isconfirm){
                            rpc.query({
                                model: 'hr.employee.leave',
                                method: 'reject_employee_leave',
                                args: [self.LeaveId, rejection_reason],
                            }).then(function(result) {
                                $('.leave_rejection_modal').modal('hide');
                            });
                        }
                    }
                );
            } else {
                self.$el.find('#cke_leave_rejection_reason_editor').addClass('border-danger');
            }
        },
    });
    
     // Add Exteneded Action to Core Registry
    core.action_registry.add('hr.xploria.company.holiday.tree.view', company_holiday_list);
    core.action_registry.add('hr.xploria.employee.leave.tree.view', hrms_employee_leave_tree_view_action);
    core.action_registry.add('hr.xploria.employee.leave.form.view', hrms_employee_leave_form_view_action);
    core.action_registry.add('hr.xploria.employee.leave.reject.view', hrms_employee_leave_reject_view_action);

});